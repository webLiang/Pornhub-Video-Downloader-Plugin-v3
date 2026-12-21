/* eslint-disable @typescript-eslint/no-explicit-any */
import reloadOnUpdate from 'virtual:reload-on-update-in-background-script';
import 'webextension-polyfill';
import M3U8Downloader from './utils/dist/m3u8-downloader-core.obf';
import { unwrapU18PlaylistBytes } from './utils/video-download-core/u18Envelope';
import MP4Downloader from './utils/dist/mp4-downloader.obf';
import {
  detectOpfsContainer,
  getOpfsExportFormat,
  opfsFileExists,
  removeOpfsFileByName,
} from './utils/video-download-core/opfs-task-cache';
import m3u8DownloadStorage from '@src/shared/storages/m3u8DownloadStorage';
import downloadHistoryStorage from '@src/shared/storages/downloadHistoryStorage';
import downloadQueueStorage, {
  type DownloadTask,
  type DownloadTaskFormat,
} from '@src/shared/storages/downloadQueueStorage';
import downloadSettingsStorage, {
  getDownloadSubdir,
  getMaxActiveTasks,
  getMaxMissingPercent,
  withDownloadSubdir,
} from '@src/shared/storages/downloadSettingsStorage';
import { DownloadSpeedTracker } from '@src/shared/utils/formatDownloadSpeed';
import { buildSanitizedDownloadFilenameWithExtension } from '@src/shared/utils/sanitizeDownloadFilename';
import {
  bindPendingDownloadId,
  clearPendingBlobFilename,
  setPendingBlobFilename,
} from '@src/shared/utils/downloadFilenameFix';
import {
  normalizeMdmConfig,
  submitMdmDownload,
  verifyMdm,
  type MdmRpcConfig,
  type MdmTransferRequest,
} from '@src/shared/utils/mdmRpc';
import { buildDnrUrlFilter } from '@src/shared/utils/dnrUrlFilter';
reloadOnUpdate('pages/background');

console.log('background loaded');

/** Resolve source page URL from task fields (pageUrl first, then Referer header). */
function resolveTaskPageUrl(task: DownloadTask): string | undefined {
  const pageUrl = task.pageUrl?.trim();
  if (pageUrl) return pageUrl;
  const referer = task.headers?.Referer?.trim();
  return referer || undefined;
}

/** Persist a completed download in history, including source page when available. */
function addHistoryRecord(task: DownloadTask, finalName: string, result?: any): void {
  void downloadHistoryStorage.addRecord(finalName, task.url, resolveTaskPageUrl(task), {
    partial: result?.partial ?? task.partialExport,
    missingSegments: result?.missingSegments ?? task.missingSegments,
    totalSegments: result?.totalSegments ?? task.targetSegment,
  });
}

// ---------------------------------------------------------------------------
// Multi-task download manager (1–6 concurrent videos + persistent wait queue)
// ---------------------------------------------------------------------------

type ActiveRunner = { kind: 'm3u8'; instance: any } | { kind: 'mp4'; instance: MP4Downloader };

const activeRunners = new Map<string, ActiveRunner>();
/** Paused tasks keep downloader instances until resume or delete */
const pausedRunners = new Map<string, ActiveRunner>();
/** Tasks passed to startTask before their runner is stored in activeRunners. */
const startingIds = new Set<string>();
/** Tasks leaving the active set while storage is still catching up. */
const settlingIds = new Set<string>();
const partialSaves = new Set<string>();
const taskOperations = new Map<string, Promise<void>>();
/** SW-restart recovery for tasks stuck in Save As / chrome.downloads write phase */
const awaitingSaveRecoveries = new Map<string, { listener: (delta: chrome.downloads.DownloadDelta) => void }>();
let scheduling = false;
/** A schedule() call arrived while a pass was already reading the queue. */
let scheduleAgain = false;
const downloadSpeedTracker = new DownloadSpeedTracker();

/** True when the task is waiting on chrome.downloads (incl. Save As), not fetching media. */
function isAwaitingSave(task: DownloadTask): boolean {
  return !!task.isFileDownloading || typeof task.chromeDownloadId === 'number';
}

type ProgressPatchInput = {
  taskId: string;
  patch: Partial<DownloadTask>;
  fetchedBytes?: number;
  hideSpeed?: boolean;
};

/** Merge progress fields with computed download speed (VDH-style byte delta / elapsed time). */
function buildProgressPatch(input: ProgressPatchInput): Partial<DownloadTask> {
  const { taskId, patch, fetchedBytes = 0, hideSpeed = false } = input;
  const downloadSpeed = downloadSpeedTracker.update(taskId, fetchedBytes, hideSpeed);
  return {
    ...patch,
    fetchedBytes,
    downloadSpeed,
  };
}

/** Serialize pause/resume/save/delete transitions so stale operations cannot resurrect a deleted task. */
function runTaskOperation(message: any, sendResponse: (response?: any) => void, handler: typeof handleQueuePause) {
  const id = String(message.taskId || '');
  const operation = (taskOperations.get(id) || Promise.resolve())
    .catch(() => {})
    .then(() => handler(message, sendResponse));
  taskOperations.set(id, operation);
  void operation.finally(() => {
    if (taskOperations.get(id) === operation) taskOperations.delete(id);
  });
}

// Read current download state
async function getDownloadState() {
  return await m3u8DownloadStorage.get();
}

type MdmMessage = {
  url?: string;
  format?: 'mp4' | 'webm' | 'm3u8';
  fileName?: string;
  pageUrl?: string;
  headers?: Record<string, string>;
  wasPaused?: boolean;
};

const mdmHeaderNames = /^(origin|referer)$/i;

/**
 * Apply temporary Origin and Referer headers while the media probe runs.
 *
 * @param url Media URL matched by the temporary DNR rule.
 * @param headers Header values that may be forwarded to the probe.
 * @param action Probe or transfer action to execute under the rule.
 * @returns The result returned by the action.
 */
async function withMdmRequestHeaders<T>(
  url: string,
  headers: Record<string, string> | undefined,
  action: () => Promise<T>,
): Promise<T> {
  const requestHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [];
  for (const [key, value] of Object.entries(headers || {})) {
    if (!mdmHeaderNames.test(key) || typeof value !== 'string' || !value) continue;
    requestHeaders.push({
      operation: chrome.declarativeNetRequest.HeaderOperation.SET,
      header: key,
      value,
    });
  }
  if (!requestHeaders.length) return action();
  const urlFilter = buildDnrUrlFilter(url);
  if (!urlFilter) return action();

  const ruleId = Math.floor(Math.random() * 1e8) + 1;
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      addRules: [
        {
          id: ruleId,
          priority: 1,
          action: {
            type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
            requestHeaders,
          },
          condition: { urlFilter },
        },
      ],
    });
    return await action();
  } finally {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] }).catch(() => undefined);
  }
}

/**
 * Read the validated MDM configuration from session storage.
 *
 * @returns The stored configuration or null when no valid configuration exists.
 */
async function getMdmConfig(): Promise<MdmRpcConfig | null> {
  const stored = await chrome.storage.session.get('mdmLocalRpc');
  return normalizeMdmConfig(stored.mdmLocalRpc);
}

/**
 * Enqueue the existing internal downloader when MDM transfer cannot proceed.
 *
 * @param message Original MDM transfer message.
 * @param reason Failure reason shown with the fallback result.
 * @returns The internal downloader response with fallback metadata.
 */
async function enqueueMdmFallback(message: MdmMessage, reason: string): Promise<any> {
  const response = await new Promise<any>(resolve => {
    void handleQueueEnqueue(
      {
        type: 'download-queue-enqueue',
        url: message.url,
        fileName: message.fileName,
        format: message.format || 'mp4',
        headers: message.headers,
        pageUrl: message.pageUrl,
      },
      resolve,
    );
  });
  return {
    ...response,
    via: 'internal',
    note: response?.success ? `MDM ${reason}，已改用内置下载。` : `MDM ${reason}，内置下载入队失败。`,
  };
}

/**
 * Validate and store MDM RPC settings after a local endpoint check.
 *
 * @param message Configuration message received from the popup.
 * @param sendResponse Callback for the asynchronous message response.
 * @returns A promise resolved after the response has been sent.
 */
async function handleMdmRpcConfigure(message: any, sendResponse: (response?: any) => void): Promise<void> {
  const config = normalizeMdmConfig(message?.config);
  if (!config) {
    sendResponse({ success: false, error: '端口或 RPC 密钥格式无效' });
    return;
  }
  try {
    await verifyMdm(config);
    await chrome.storage.session.set({ mdmLocalRpc: config });
    sendResponse({ success: true });
  } catch (error) {
    sendResponse({
      success: false,
      error: error instanceof Error ? error.message : '无法验证本机 MDM',
    });
  }
}

/**
 * Submit a media URL to MDM and fall back to the internal downloader on failure.
 *
 * @param message Media transfer message received from the popup.
 * @param sendResponse Callback for the asynchronous message response.
 * @returns A promise resolved after the response has been sent.
 */
async function handleMdmRpcTransfer(message: MdmMessage, sendResponse: (response?: any) => void): Promise<void> {
  const config = await getMdmConfig();
  if (!config) {
    sendResponse({ success: false, error: '未连接本机 MDM' });
    return;
  }
  const url = typeof message.url === 'string' ? message.url.trim() : '';
  const format = message.format || 'mp4';
  if (!/^https?:\/\//i.test(url)) {
    sendResponse({ success: false, error: '媒体直链无效' });
    return;
  }
  const downloadSubdir = await getDownloadSubdir();
  const request: MdmTransferRequest = {
    url,
    format,
    fileName: message.fileName || 'video',
    downloadSubdir,
    pageUrl: message.pageUrl,
    headers: message.headers,
  };
  try {
    const result = await withMdmRequestHeaders(url, message.headers, () => submitMdmDownload(config, request));
    sendResponse({ success: true, via: 'mdm', gid: result.gid, size: result.size });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '直链校验失败';
    sendResponse(await enqueueMdmFallback(message, reason));
  }
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[background] Received message:', message);

  if (message.type === 'mdm-rpc-capable') {
    sendResponse({ ready: true });
    return false;
  } else if (message.type === 'mdm-rpc-configure') {
    void handleMdmRpcConfigure(message, sendResponse);
    return true;
  } else if (message.type === 'mdm-rpc-transfer') {
    void handleMdmRpcTransfer(message, sendResponse);
    return true;
  }

  // Queue mode
  if (message.type === 'download-queue-enqueue') {
    handleQueueEnqueue(message, sendResponse);
    return true;
  } else if (message.type === 'download-queue-cancel' || message.type === 'download-queue-delete') {
    runTaskOperation(message, sendResponse, handleQueueDelete);
    return true;
  } else if (message.type === 'download-queue-pause') {
    runTaskOperation(message, sendResponse, handleQueuePause);
    return true;
  } else if (message.type === 'download-queue-resume') {
    runTaskOperation(message, sendResponse, handleQueueResume);
    return true;
  } else if (message.type === 'download-queue-save-partial') {
    runTaskOperation(message, sendResponse, handleQueueSavePartial);
    return true;
  } else if (message.type === 'download-queue-clear-queued') {
    downloadQueueStorage.clearQueued().then(() => sendResponse({ success: true }));
    return true;
  } else if (message.type === 'download-queue-clear-errors') {
    void downloadQueueStorage.get().then(async state => {
      for (const task of state.tasks.filter(t => t.status === 'error')) await deleteTaskAndPurge(task.id);
      sendResponse({ success: true });
    });
    return true;
  } else if (message.type === 'download-queue-snapshot') {
    downloadQueueStorage.get().then(state => sendResponse({ success: true, state }));
    return true;
  }

  // Legacy M3U8 download messages
  if (message.type === 'm3u8-download-start') {
    // Legacy path: enqueue (no longer single-task limited)
    handleQueueEnqueue(
      {
        type: 'download-queue-enqueue',
        url: message.url,
        fileName: message.fileName,
        format: 'm3u8',
        headers: message.headers,
      },
      sendResponse,
    );
    return true; // keep channel open for async sendResponse
  } else if (message.type === 'm3u8-download-cancel') {
    // Legacy cancel: stop all active m3u8 tasks
    cancelAllByKind('m3u8').then(() => sendResponse({ success: true }));
    return true;
  } else if (message.type === 'm3u8-download-status') {
    getDownloadState().then(state => {
      sendResponse(state);
    });
    return true; // keep channel open for async sendResponse
  } else if (message.type === 'mp4-download-start') {
    handleQueueEnqueue(
      {
        type: 'download-queue-enqueue',
        url: message.url,
        fileName: message.fileName,
        format: 'mp4',
        headers: message.headers,
      },
      sendResponse,
    );
    return true;
  } else if (message.type === 'mp4-download-cancel') {
    cancelAllByKind('mp4').then(() => sendResponse({ success: true }));
    return true;
  } else if (message.type === 'open-downloads-folder') {
    chrome.downloads.showDefaultFolder();
    sendResponse({ success: true });
    return false;
  } else if (message.type === 'open-download-item') {
    openDownloadItem(message, sendResponse);
    return true;
  } else if (message.type === 'ext-fetch-text') {
    handleExtFetchText(message, sendResponse);
    return true;
  }

  return false;
});

const EXT_FETCH_TIMEOUT_MS = 20000;

/** Headers fetch() cannot set in a service worker; attach them with a session DNR rule. */
const EXT_FETCH_DNR_HEADERS = /^(origin|referer)$/i;

/**
 * Content-script helper: fetch a URL from the SW (bypasses page CORS).
 * Only http(s) is allowed. Origin/Referer are applied via declarativeNetRequest.
 */
function handleExtFetchText(
  message: { url?: string; headers?: Record<string, string>; credentials?: string; timeoutMs?: number },
  sendResponse: (response: unknown) => void,
): void {
  const url = typeof message.url === 'string' ? message.url.trim() : '';
  if (!/^https?:\/\//i.test(url)) {
    sendResponse({ ok: false, error: 'invalid url' });
    return;
  }

  const headers = new Headers();
  const dnrHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [];
  if (message.headers && typeof message.headers === 'object') {
    for (const [key, value] of Object.entries(message.headers)) {
      if (typeof value !== 'string' || !value) continue;
      if (EXT_FETCH_DNR_HEADERS.test(key)) {
        dnrHeaders.push({
          operation: chrome.declarativeNetRequest.HeaderOperation.SET,
          header: key,
          value,
        });
      } else {
        headers.set(key, value);
      }
    }
  }

  const abort = new AbortController();
  const timeoutMs =
    typeof message.timeoutMs === 'number' && Number.isFinite(message.timeoutMs)
      ? Math.max(1000, Math.min(EXT_FETCH_TIMEOUT_MS, message.timeoutMs))
      : EXT_FETCH_TIMEOUT_MS;
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  const ruleId = dnrHeaders.length ? Math.ceil(Math.random() * 1e8) : 0;

  void (async () => {
    try {
      if (ruleId) {
        await chrome.declarativeNetRequest.updateSessionRules({
          addRules: [
            {
              id: ruleId,
              priority: 1,
              action: {
                type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
                requestHeaders: dnrHeaders,
              },
              condition: { urlFilter: url },
            },
          ],
        });
      }
      const response = await fetch(url, {
        headers,
        signal: abort.signal,
        // Include site cookies only when the content script asks (player hops).
        ...(message.credentials === 'include' ? { credentials: 'include' as const } : {}),
      });
      const bytes = unwrapU18PlaylistBytes(await response.arrayBuffer(), response.url || url);
      const text = new TextDecoder().decode(bytes);
      sendResponse({ ok: response.ok, status: response.status, text, url: response.url });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    } finally {
      clearTimeout(timer);
      if (ruleId) {
        try {
          await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] });
        } catch {
          // rule may already be gone
        }
      }
    }
  })();
}

// Resume wait queue when background SW wakes or restarts
schedule();

/** Raising the simultaneous limit should start queued videos without waiting for another event. */
downloadSettingsStorage.subscribe(() => {
  schedule();
});

async function cancelAllByKind(kind: ActiveRunner['kind']) {
  const ids = [...activeRunners.entries()].filter(([, r]) => r.kind === kind).map(([id]) => id);
  await Promise.allSettled(ids.map(id => deleteTaskAndPurge(id)));
}

/** Detach Save As recovery listener if one is registered for this task. */
function clearAwaitingSaveRecovery(taskId: string): void {
  const entry = awaitingSaveRecoveries.get(taskId);
  if (!entry) return;
  try {
    chrome.downloads.onChanged.removeListener(entry.listener);
  } catch {
    // ignore
  }
  awaitingSaveRecoveries.delete(taskId);
}

async function deleteTaskAndPurge(taskId: string) {
  clearAwaitingSaveRecovery(taskId);
  partialSaves.delete(taskId);
  startingIds.delete(taskId);
  settlingIds.delete(taskId);
  const runner = activeRunners.get(taskId) || pausedRunners.get(taskId);
  if (runner) {
    try {
      if (runner.kind === 'm3u8') {
        (runner.instance as any).destroy(true);
      } else {
        runner.instance.destroy(true);
      }
    } catch {
      // ignore
    }
    activeRunners.delete(taskId);
    pausedRunners.delete(taskId);
  }
  const state = await downloadQueueStorage.get();
  const task = state.tasks.find(t => t.id === taskId);
  if (task?.opfsCacheFileName) {
    await removeOpfsFileByName(task.opfsCacheFileName);
  }
  await downloadQueueStorage.removeTask(taskId);
  downloadSpeedTracker.clear(taskId);
  schedule();
}

async function handleQueueEnqueue(message: any, sendResponse: (response?: any) => void) {
  try {
    const url = (message.url || '').trim();
    const format: DownloadTaskFormat = message.format || 'm3u8';
    const fileName = (message.fileName || '').trim() || 'video';
    const headers = message.headers;
    const quality = typeof message.quality === 'string' ? message.quality.trim() : undefined;
    const fallbackUrls = Array.isArray(message.fallbackUrls)
      ? message.fallbackUrls
          .filter((value: unknown): value is string => typeof value === 'string')
          .map((value: string) => value.trim())
          .filter((value: string) => value && value !== url)
      : undefined;
    const pageUrl =
      (typeof message.pageUrl === 'string' ? message.pageUrl.trim() : undefined) ||
      (typeof headers?.Referer === 'string' ? headers.Referer.trim() : undefined);

    if (!url) {
      sendResponse({ success: false, error: 'URL 不能为空' });
      return;
    }

    const id = await downloadQueueStorage.enqueue({
      url,
      fileName,
      format,
      quality,
      pageUrl,
      headers,
      fallbackUrls,
    });
    schedule();
    sendResponse({ success: true, id });
  } catch (e: any) {
    sendResponse({ success: false, error: e?.message || '入队失败' });
  }
}

async function handleQueueDelete(message: any, sendResponse: (response?: any) => void) {
  try {
    const taskId = message.taskId;
    if (!taskId) {
      sendResponse({ success: false, error: 'taskId is required' });
      return;
    }
    await deleteTaskAndPurge(taskId);
    sendResponse({ success: true });
  } catch (e: any) {
    sendResponse({ success: false, error: e?.message || 'delete failed' });
  }
}

async function handleQueuePause(message: any, sendResponse: (response?: any) => void) {
  const taskId = message.taskId;
  try {
    if (!taskId) {
      sendResponse({ success: false, error: 'taskId is required' });
      return;
    }
    const task = (await downloadQueueStorage.get()).tasks.find(t => t.id === taskId);
    if (!task || isAwaitingSave(task) || partialSaves.has(taskId)) {
      sendResponse({ success: false, error: 'Task is already saving' });
      return;
    }
    const runner = activeRunners.get(taskId);
    if (!runner) {
      console.warn('[background] pause: no runner for taskId (Map out of sync?)', taskId, 'active:', [
        ...activeRunners.keys(),
      ]);
      sendResponse({ success: false, error: 'Task is not active (internal runner missing)' });
      return;
    }
    if (runner.kind === 'm3u8') {
      await (runner.instance as any).pauseSoft();
    } else {
      runner.instance.pauseSoft();
      await new Promise(r => setTimeout(r, 80));
    }
    activeRunners.delete(taskId);
    pausedRunners.set(taskId, runner);
    const bytes = runner.kind === 'mp4' ? runner.instance.getBytesReceived() : undefined;
    await downloadQueueStorage.updateTask(taskId, {
      status: 'paused',
      cachedBytes: bytes,
      downloadSpeed: undefined,
    });
    downloadSpeedTracker.clear(taskId);
    sendResponse({ success: true });
    schedule();
  } catch (e: any) {
    const runner = activeRunners.get(taskId);
    if (runner?.kind === 'm3u8') {
      activeRunners.delete(taskId);
      pausedRunners.set(taskId, runner);
      await downloadQueueStorage.updateTask(taskId, {
        status: 'paused',
        error: e?.message || 'Failed to commit paused download',
        isFileDownloading: false,
        chromeDownloadId: undefined,
        downloadSpeed: undefined,
      });
      downloadSpeedTracker.clear(taskId);
      schedule();
    }
    sendResponse({ success: false, error: e?.message || 'pause failed' });
  }
}

/**
 * Count videos that currently occupy a download slot.
 * Paused and failed tasks are excluded so the queue can start the next one.
 */
function occupiedSlotCount(tasks: DownloadTask[]): number {
  const ids = new Set<string>();
  for (const task of tasks) {
    if (task.status === 'downloading' && !settlingIds.has(task.id)) ids.add(task.id);
  }
  for (const id of activeRunners.keys()) {
    if (!settlingIds.has(id)) ids.add(id);
  }
  for (const id of startingIds) ids.add(id);
  return ids.size;
}

/**
 * Drop a task from the active set, persist the terminal state, then fill the free slot.
 * settlingIds stops a concurrent schedule from restarting that same download mid-update.
 */
function settleTask(taskId: string, persist: () => Promise<unknown>): void {
  settlingIds.add(taskId);
  activeRunners.delete(taskId);
  void persist().finally(() => {
    settlingIds.delete(taskId);
    schedule();
  });
}

/**
 * Continue a paused downloader that is already in memory.
 * Used for an immediate resume and for a queued resume once a slot opens.
 */
async function continuePausedTask(task: DownloadTask): Promise<void> {
  const runner = pausedRunners.get(task.id);
  if (!runner || task.partialExport || isAwaitingSave(task) || partialSaves.has(task.id)) return;
  pausedRunners.delete(task.id);
  await downloadQueueStorage.updateTask(task.id, {
    status: 'downloading',
    error: undefined,
    retriesExhausted: false,
    retryAttempt: 0,
  });
  activeRunners.set(task.id, runner);

  if (runner.kind === 'm3u8') {
    (runner.instance as any).resume();
    return;
  }

  const downloadSubdir = await getDownloadSubdir();
  void runner.instance.start({
    url: task.url,
    fileName: task.fileName || 'video',
    headers: task.headers,
    opfsFileName: task.opfsCacheFileName,
    resumeFromByte: task.cachedBytes || 0,
    downloadSubdir,
    onProgress: (data: any) => {
      const progress = data.progress >= 0 ? data.progress : 0;
      const patch: Partial<DownloadTask> = {
        progress,
        finishNum: data.isFileDownloading ? 1 : 0,
        targetSegment: 1,
        errorNum: 0,
        isFileDownloading: data.isFileDownloading,
        fileDownloadProgress: data.isFileDownloading ? data.progress : undefined,
        cachedBytes: data.bytesReceived,
      };
      if (typeof data.chromeDownloadId === 'number') {
        patch.chromeDownloadId = data.chromeDownloadId;
      }
      downloadQueueStorage.updateTask(
        task.id,
        buildProgressPatch({
          taskId: task.id,
          fetchedBytes: data.bytesReceived || 0,
          hideSpeed: data.isFileDownloading,
          patch,
        }),
      );
    },
    onComplete: (data: any) => {
      clearAwaitingSaveRecovery(task.id);
      const finalName = data.fileName || task.fileName || 'video';
      addHistoryRecord(task, finalName);
      pausedRunners.delete(task.id);
      settleTask(task.id, () => downloadQueueStorage.removeTask(task.id));
      chrome.runtime
        .sendMessage({ type: 'download-task-complete', taskId: task.id, fileName: finalName })
        .catch(() => {});
    },
    onError: (error: string) => {
      clearAwaitingSaveRecovery(task.id);
      pausedRunners.delete(task.id);
      settleTask(task.id, () =>
        downloadQueueStorage.updateTask(task.id, {
          status: 'error',
          error,
          isFileDownloading: false,
          chromeDownloadId: undefined,
        }),
      );
      chrome.runtime.sendMessage({ type: 'download-task-error', taskId: task.id, error }).catch(() => {});
    },
  });
}

async function handleQueueResume(message: any, sendResponse: (response?: any) => void) {
  try {
    const taskId = message.taskId;
    if (!taskId) {
      sendResponse({ success: false, error: 'taskId is required' });
      return;
    }
    const state = await downloadQueueStorage.get();
    const task = state.tasks.find(t => t.id === taskId);
    if (!task || task.status !== 'paused') {
      sendResponse({ success: false, error: 'Task is not paused' });
      return;
    }
    if (task.partialExport) {
      sendResponse({ success: false, error: 'Partial export is prepared; save it again instead of resuming' });
      return;
    }
    if (isAwaitingSave(task) || partialSaves.has(taskId)) {
      sendResponse({ success: false, error: 'Task is already saving' });
      return;
    }
    const runner = pausedRunners.get(taskId);
    if (!runner) {
      sendResponse({ success: false, error: 'Resume unavailable (reload clears in-memory runners)' });
      return;
    }
    const [settings, latest] = await Promise.all([downloadSettingsStorage.get(), downloadQueueStorage.get()]);
    // Reserve before any further await so two resumes cannot both pass a limit of 1.
    if (occupiedSlotCount(latest.tasks) >= getMaxActiveTasks(settings)) {
      await downloadQueueStorage.updateTask(taskId, {
        status: 'queued',
        error: undefined,
        retriesExhausted: false,
        retryAttempt: 0,
      });
      sendResponse({ success: true, queued: true });
      return;
    }
    startingIds.add(taskId);
    try {
      await continuePausedTask(task);
    } finally {
      startingIds.delete(taskId);
    }
    sendResponse({ success: true });
    schedule();
  } catch (e: any) {
    sendResponse({ success: false, error: e?.message || 'resume failed' });
  }
}

/** Stop this HLS task and save all successfully fetched segments, including buffered segments after gaps. */
async function handleQueueSavePartial(message: any, sendResponse: (response?: any) => void) {
  const taskId = message.taskId;
  try {
    const task = (await downloadQueueStorage.get()).tasks.find(t => t.id === taskId);
    if (!task || task.format !== 'm3u8' || !task.finishNum || isAwaitingSave(task) || partialSaves.has(taskId)) {
      sendResponse({ success: false, error: 'No available segments to save, or task is already saving' });
      return;
    }
    const runner = activeRunners.get(taskId) || pausedRunners.get(taskId);
    partialSaves.add(taskId);
    if (runner?.kind === 'm3u8') {
      pausedRunners.delete(taskId);
      activeRunners.set(taskId, runner);
      await downloadQueueStorage.updateTask(taskId, {
        status: 'downloading',
        error: undefined,
        downloadSpeed: undefined,
      });
      // The export may wait on the browser's save dialog; report acceptance immediately.
      void runner.instance.savePartial().catch(async (error: any) => {
        partialSaves.delete(taskId);
        if (activeRunners.get(taskId) !== runner) return;
        activeRunners.delete(taskId);
        pausedRunners.set(taskId, runner);
        await downloadQueueStorage.updateTask(taskId, {
          status: 'paused',
          error: error?.message || 'Failed to save downloaded segments',
          isFileDownloading: false,
          chromeDownloadId: undefined,
        });
        schedule();
      });
    } else if (task.opfsCacheFileName && (await opfsFileExists(task.opfsCacheFileName))) {
      // A service worker restart loses in-memory buffers; export only the committed cache.
      const cachedSegments = task.cachedSegments ?? 0;
      if (!cachedSegments) throw new Error('Cached segment count unavailable; restart this task to download again');
      const { extension } = getOpfsExportFormat(await detectOpfsContainer(task.opfsCacheFileName), task.format);
      const base = (task.fileName || 'video').replace(/\.(?:mp4|ts|m3u8)$/i, '');
      const exportTask: DownloadTask = {
        ...task,
        partialExport: true,
        missingSegments: Math.max(0, task.targetSegment - cachedSegments),
        exportFileName: task.exportFileName || `${base}-partial.${extension}`,
      };
      await downloadQueueStorage.updateTask(taskId, exportTask);
      void reExportFromOpfs(exportTask).finally(() => partialSaves.delete(taskId));
    } else {
      throw new Error('Download cache unavailable; restart this task to download again');
    }
    sendResponse({ success: true });
  } catch (error: any) {
    partialSaves.delete(taskId);
    sendResponse({ success: false, error: error?.message || 'Failed to save downloaded segments' });
  }
}

/**
 * Resolve chrome.downloads id for an awaiting-save task (stored id, else in_progress filename match).
 */
async function resolveChromeDownloadId(task: DownloadTask): Promise<number | undefined> {
  if (typeof task.chromeDownloadId === 'number') {
    return task.chromeDownloadId;
  }
  try {
    const items = await chrome.downloads.search({ state: 'in_progress' });
    const base = (task.fileName || '').replace(/\.(mp4|ts|webm)$/i, '').trim();
    if (!base) return undefined;
    const match = items.find(i => {
      const name = `${i.filename || ''} ${i.finalUrl || ''}`;
      return name.includes(base);
    });
    return match?.id;
  } catch {
    return undefined;
  }
}

/** Finish a task whose chrome.downloads item already completed after SW restart. */
async function finishAwaitingSaveTask(task: DownloadTask): Promise<void> {
  clearAwaitingSaveRecovery(task.id);
  if (task.opfsCacheFileName) {
    await removeOpfsFileByName(task.opfsCacheFileName);
  }
  const finalName = task.exportFileName || task.fileName || 'video';
  addHistoryRecord(task, finalName);
  await downloadQueueStorage.removeTask(task.id);
  downloadSpeedTracker.clear(task.id);
  chrome.runtime
    .sendMessage({
      type: 'download-task-complete',
      taskId: task.id,
      fileName: finalName,
      partial: task.partialExport,
      missingSegments: task.missingSegments,
    })
    .catch(() => {});
  schedule();
}

/** Mark task error when Save As recovery cannot continue. */
async function failAwaitingSaveTask(task: DownloadTask, error: string): Promise<void> {
  clearAwaitingSaveRecovery(task.id);
  await downloadQueueStorage.updateTask(task.id, {
    status: 'error',
    error,
    isFileDownloading: false,
    chromeDownloadId: undefined,
  });
  downloadSpeedTracker.clear(task.id);
  chrome.runtime.sendMessage({ type: 'download-task-error', taskId: task.id, error }).catch(() => {});
  schedule();
}

/** Re-attach onChanged for an in-progress chrome.downloads item (e.g. open Save As dialog). */
function attachAwaitingSaveListener(task: DownloadTask, chromeDownloadId: number): void {
  if (awaitingSaveRecoveries.has(task.id)) return;

  const listener = (delta: chrome.downloads.DownloadDelta) => {
    if (delta.id !== chromeDownloadId) return;

    if (delta.state?.current === 'complete') {
      void finishAwaitingSaveTask(task);
      return;
    }
    if (delta.state?.current === 'interrupted') {
      void (async () => {
        clearAwaitingSaveRecovery(task.id);
        // Prefer OPFS re-export over hard fail when cache still exists
        if (task.opfsCacheFileName && (await opfsFileExists(task.opfsCacheFileName))) {
          await reExportFromOpfs(task);
          return;
        }
        await failAwaitingSaveTask(task, delta.error?.current || 'Download interrupted');
      })();
    }
  };

  awaitingSaveRecoveries.set(task.id, { listener });
  chrome.downloads.onChanged.addListener(listener);
  void downloadQueueStorage.updateTask(task.id, {
    status: 'downloading',
    isFileDownloading: true,
    chromeDownloadId,
    progress: Math.max(task.progress || 0, 90),
  });
  console.log('[background] recoverAwaitingSave: re-attached listener', {
    taskId: task.id,
    chromeDownloadId,
  });
}

/** Ensure offscreen document exists for OPFS → blob URL. */
async function ensureOffscreenForOpfsExport(): Promise<void> {
  if (!chrome.offscreen) throw new Error('chrome.offscreen API not available');
  const OFFSCREEN_PATH = 'src/pages/offscreen/index.html';
  try {
    const globalScope = self as any;
    const clients = await globalScope.clients?.matchAll();
    if (clients?.some((c: any) => c.url?.includes(OFFSCREEN_PATH))) return;
  } catch {
    // fall through
  }
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.BLOBS],
      justification: 'Create blob URL from OPFS for download recovery',
    });
  } catch (err: any) {
    if (err?.message?.includes('already exists')) return;
    throw err;
  }
}

/**
 * Re-run only OPFS → blob → chrome.downloads (no media re-fetch).
 * Used when the previous chrome.downloads item was lost/interrupted after SW restart.
 */
async function reExportFromOpfs(task: DownloadTask): Promise<void> {
  if (awaitingSaveRecoveries.has(task.id)) return;
  const opfsName = task.opfsCacheFileName;
  if (!opfsName || !(await opfsFileExists(opfsName))) {
    await failAwaitingSaveTask(task, 'Save interrupted; cached file missing');
    return;
  }

  const { extension: ext, mimeType } = getOpfsExportFormat(await detectOpfsContainer(opfsName), task.format);
  const downloadSubdir = await getDownloadSubdir();
  const downloadFileName = withDownloadSubdir(
    buildSanitizedDownloadFilenameWithExtension(task.exportFileName || task.fileName || 'video', ext),
    downloadSubdir,
  );

  await downloadQueueStorage.updateTask(task.id, {
    status: 'downloading',
    isFileDownloading: true,
    progress: Math.max(task.progress || 0, 90),
    error: undefined,
  });

  try {
    await ensureOffscreenForOpfsExport();
    const response = await chrome.runtime.sendMessage({
      type: 'OPFS_TO_BLOB_URL',
      filename: opfsName,
      mimeType,
      downloadId: `recover-${task.id}-${Date.now()}`,
    });
    if (!response?.ok || !response?.blobUrl) {
      throw new Error(response?.error || 'Failed to create blob URL from OPFS');
    }
    const blobUrl = response.blobUrl as string;

    await new Promise<void>((resolve, reject) => {
      let chromeDownloadId: number | null = null;
      const listener = (delta: chrome.downloads.DownloadDelta) => {
        if (chromeDownloadId == null || delta.id !== chromeDownloadId) return;
        if (delta.state?.current === 'complete') {
          chrome.downloads.onChanged.removeListener(listener);
          awaitingSaveRecoveries.delete(task.id);
          void finishAwaitingSaveTask(task).then(() => resolve());
        } else if (delta.state?.current === 'interrupted') {
          chrome.downloads.onChanged.removeListener(listener);
          awaitingSaveRecoveries.delete(task.id);
          reject(new Error(delta.error?.current || 'Download interrupted'));
        }
      };
      // Placeholder entry so schedule() won't start a second recovery
      awaitingSaveRecoveries.set(task.id, { listener });
      chrome.downloads.onChanged.addListener(listener);
      setPendingBlobFilename(blobUrl, downloadFileName);
      chrome.downloads.download(
        { url: blobUrl, filename: downloadFileName, saveAs: false, conflictAction: 'uniquify' },
        id => {
          if (chrome.runtime.lastError) {
            clearPendingBlobFilename(blobUrl);
            chrome.downloads.onChanged.removeListener(listener);
            awaitingSaveRecoveries.delete(task.id);
            reject(new Error(chrome.runtime.lastError.message || 'Download failed'));
            return;
          }
          chromeDownloadId = id;
          bindPendingDownloadId(id, blobUrl);
          void downloadQueueStorage.updateTask(task.id, {
            chromeDownloadId: id,
            isFileDownloading: true,
          });
        },
      );
    });
  } catch (err: any) {
    clearAwaitingSaveRecovery(task.id);
    await failAwaitingSaveTask(task, err?.message || 'Failed to re-export cached file');
  }
}

/**
 * After SW restart: finish/complete chrome.downloads wait, or re-export from OPFS.
 * Never re-queues a full media download for awaiting-save tasks.
 */
async function recoverAwaitingSave(task: DownloadTask): Promise<void> {
  if (activeRunners.has(task.id) || pausedRunners.has(task.id) || awaitingSaveRecoveries.has(task.id)) {
    return;
  }

  const downloadId = await resolveChromeDownloadId(task);
  if (typeof downloadId === 'number') {
    try {
      const results = await chrome.downloads.search({ id: downloadId });
      const item = results?.[0];
      if (item?.state === 'complete') {
        await finishAwaitingSaveTask(task);
        return;
      }
      if (item?.state === 'in_progress') {
        attachAwaitingSaveListener(task, downloadId);
        return;
      }
      // interrupted / missing → try OPFS re-export below
    } catch (err) {
      console.warn('[background] recoverAwaitingSave search failed', task.id, err);
    }
  }

  if (task.opfsCacheFileName && (await opfsFileExists(task.opfsCacheFileName))) {
    await reExportFromOpfs(task);
    return;
  }

  await failAwaitingSaveTask(task, 'Save interrupted; cached file missing');
}

/** Fill free download slots from the persistent queue, up to the saved simultaneous limit. */
function schedule() {
  if (scheduling) {
    scheduleAgain = true;
    return;
  }
  scheduling = true;
  void runSchedulePass()
    .catch(error => {
      console.error('[background] schedule error:', error);
    })
    .finally(() => {
      scheduling = false;
      if (!scheduleAgain) return;
      scheduleAgain = false;
      schedule();
    });
}

/** One scheduler pass: recover orphans, then start the oldest queued videos that fit. */
async function runSchedulePass() {
  const state = await downloadQueueStorage.get();
  const tasks = state.tasks || [];

  const taskIds = new Set(tasks.map(t => t.id));
  for (const id of pausedRunners.keys()) {
    if (!taskIds.has(id)) pausedRunners.delete(id);
  }
  for (const id of awaitingSaveRecoveries.keys()) {
    if (!taskIds.has(id)) clearAwaitingSaveRecovery(id);
  }

  // SW restart: tasks in Save As / write phase must NOT be requeued as full downloads
  const awaitingSaveOrphans = tasks.filter(
    t =>
      t.status === 'downloading' &&
      isAwaitingSave(t) &&
      !activeRunners.has(t.id) &&
      !pausedRunners.has(t.id) &&
      !awaitingSaveRecoveries.has(t.id),
  );
  for (const t of awaitingSaveOrphans) {
    recoverAwaitingSave(t).catch(err => {
      console.error('[background] recoverAwaitingSave error:', err);
    });
  }

  // SW restart drops in-memory runners for downloading tasks in storage.
  // Revert orphan "downloading" rows (fetch phase only) to queued so the queue does not stall.
  const staleDownloading = tasks.filter(
    t =>
      t.status === 'downloading' &&
      !settlingIds.has(t.id) &&
      !startingIds.has(t.id) &&
      !isAwaitingSave(t) &&
      !activeRunners.has(t.id) &&
      !pausedRunners.has(t.id),
  );

  if (staleDownloading.length) {
    await Promise.allSettled(
      staleDownloading.map(t =>
        downloadQueueStorage.updateTask(t.id, {
          status: 'queued',
          startedAt: undefined,
          isFileDownloading: false,
          fileDownloadProgress: undefined,
          chromeDownloadId: undefined,
        }),
      ),
    );
  }

  const [refreshedState, settings] = await Promise.all([downloadQueueStorage.get(), downloadSettingsStorage.get()]);
  const refreshed = refreshedState.tasks || [];
  const queued = refreshed.filter(t => t.status === 'queued').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const maxActive = getMaxActiveTasks(settings);

  // Do not delete activeRunners based on storage downloading list alone.
  // Storage and memory can briefly diverge; premature delete breaks pause/delete runner lookup
  // while M3U8Downloader still runs. Release runners in onComplete/onError/pause/delete.

  let occupied = occupiedSlotCount(refreshed);
  for (const task of queued) {
    if (occupied >= maxActive) break;
    if (activeRunners.has(task.id) || startingIds.has(task.id) || settlingIds.has(task.id)) continue;
    occupied += 1;
    void startTask(task).catch(err => {
      console.error('[background] startTask error:', err);
    });
  }
}

/**
 * Start one queued video, or continue its paused runner when the user asked to resume into the queue.
 */
async function startTask(task: DownloadTask) {
  if (activeRunners.has(task.id) || startingIds.has(task.id) || settlingIds.has(task.id)) return;
  startingIds.add(task.id);
  try {
    if (pausedRunners.has(task.id)) {
      await continuePausedTask(task);
      return;
    }

    downloadSpeedTracker.clear(task.id);
    await downloadQueueStorage.updateTask(task.id, {
      status: 'downloading',
      startedAt: Date.now(),
      error: undefined,
      isFileDownloading: false,
      chromeDownloadId: undefined,
    });

    if (task.format === 'm3u8') {
      await startM3u8Task(task);
    } else {
      await startMp4Task(task);
    }
  } finally {
    startingIds.delete(task.id);
  }
}

async function startM3u8Task(task: DownloadTask) {
  const [downloadSubdir, settings] = await Promise.all([getDownloadSubdir(), downloadSettingsStorage.get()]);
  let latestProgress: Partial<DownloadTask> = {};
  const isCurrentRunner = () =>
    activeRunners.get(task.id)?.instance === downloader || pausedRunners.get(task.id)?.instance === downloader;
  const downloader = new M3U8Downloader({
    maxConcurrent: /^https:\/\/(?:[a-z0-9-]+\.)?surrit\.com\//i.test(task.url) ? 4 : 10,
    retryInterval: 2000,
    timeout: 15000,
    dataTimeout: 600000,
    onProgress: (data: any) => {
      if (!isCurrentRunner()) return;
      const patch: Partial<DownloadTask> = {
        progress: data.progress,
        finishNum: data.finishNum,
        errorNum: data.errorNum,
        targetSegment: data.targetSegment,
        fileDownloadProgress: data.fileDownloadProgress,
        isFileDownloading: data.isFileDownloading || partialSaves.has(task.id),
        retriesExhausted: data.retriesExhausted,
        retryAttempt: data.retryAttempt,
        maxSegmentAttempts: data.maxSegmentAttempts,
      };
      if (typeof data.partial === 'boolean') patch.partialExport = data.partial;
      if (typeof data.missingSegments === 'number') patch.missingSegments = data.missingSegments;
      if (typeof data.cachedSegments === 'number') patch.cachedSegments = data.cachedSegments;
      if (data.fileName) patch.exportFileName = data.fileName;
      if (typeof data.chromeDownloadId === 'number') {
        patch.chromeDownloadId = data.chromeDownloadId;
      }
      latestProgress = { ...latestProgress, ...patch };
      downloadQueueStorage.updateTask(
        task.id,
        buildProgressPatch({
          taskId: task.id,
          fetchedBytes: data.bytesReceived || 0,
          hideSpeed: !!data.isFileDownloading,
          patch,
        }),
      );
    },
    onError: (error: string) => {
      if (!isCurrentRunner()) return;
      clearAwaitingSaveRecovery(task.id);
      partialSaves.delete(task.id);
      const runner = activeRunners.get(task.id) || pausedRunners.get(task.id);
      // Keep the runner for a partial failure so the user can resume it later.
      // A hard failure still frees the slot; the row stays in the list as error.
      if (runner && latestProgress.finishNum) pausedRunners.set(task.id, runner);
      else pausedRunners.delete(task.id);
      downloadSpeedTracker.clear(task.id);
      settleTask(task.id, () =>
        downloadQueueStorage.updateTask(task.id, {
          status: latestProgress.finishNum ? 'paused' : 'error',
          error,
          isFileDownloading: false,
          chromeDownloadId: undefined,
          downloadSpeed: undefined,
        }),
      );
      chrome.runtime.sendMessage({ type: 'download-task-error', taskId: task.id, error }).catch(() => {});
    },
    onComplete: (data: any) => {
      if (!isCurrentRunner()) return;
      clearAwaitingSaveRecovery(task.id);
      partialSaves.delete(task.id);
      const finalName = data.fileName || task.fileName || 'video';
      addHistoryRecord({ ...task, ...latestProgress }, finalName, data);
      try {
        downloader.destroy();
      } catch {
        // ignore
      }
      pausedRunners.delete(task.id);
      downloadSpeedTracker.clear(task.id);
      settleTask(task.id, () => downloadQueueStorage.removeTask(task.id));
      chrome.runtime
        .sendMessage({
          type: 'download-task-complete',
          taskId: task.id,
          fileName: finalName,
          partial: data.partial,
          missingSegments: data.missingSegments,
        })
        .catch(() => {});
    },
  });

  activeRunners.set(task.id, { kind: 'm3u8', instance: downloader });

  downloader.start(task.url, {
    isGetMP4: false,
    fileName: task.fileName || '',
    headers: task.headers || undefined,
    opfsFileName: task.opfsCacheFileName,
    downloadSubdir,
    fallbackPlaylistUrls: task.fallbackUrls,
    maxMissingRatio: getMaxMissingPercent(settings) / 100,
    maxSegmentAttempts: 4,
  });
}

async function startMp4Task(task: DownloadTask) {
  const downloadSubdir = await getDownloadSubdir();
  const downloader = new MP4Downloader();
  activeRunners.set(task.id, { kind: 'mp4', instance: downloader });

  downloader.start({
    url: task.url,
    fileName: task.fileName || 'video',
    headers: task.headers,
    opfsFileName: task.opfsCacheFileName,
    resumeFromByte: 0,
    downloadSubdir,
    onProgress: (data: any) => {
      const progress = data.progress >= 0 ? data.progress : 0;
      const patch: Partial<DownloadTask> = {
        progress,
        finishNum: data.isFileDownloading ? 1 : 0,
        targetSegment: 1,
        errorNum: 0,
        isFileDownloading: data.isFileDownloading,
        fileDownloadProgress: data.isFileDownloading ? data.progress : undefined,
        cachedBytes: data.bytesReceived,
      };
      if (typeof data.chromeDownloadId === 'number') {
        patch.chromeDownloadId = data.chromeDownloadId;
      }
      downloadQueueStorage.updateTask(
        task.id,
        buildProgressPatch({
          taskId: task.id,
          fetchedBytes: data.bytesReceived || 0,
          hideSpeed: !!data.isFileDownloading,
          patch,
        }),
      );
    },
    onComplete: (data: any) => {
      clearAwaitingSaveRecovery(task.id);
      const finalName = data.fileName || task.fileName || 'video';
      addHistoryRecord(task, finalName);
      pausedRunners.delete(task.id);
      settleTask(task.id, () => downloadQueueStorage.removeTask(task.id));
      chrome.runtime
        .sendMessage({ type: 'download-task-complete', taskId: task.id, fileName: finalName })
        .catch(() => {});
    },
    onError: (error: string) => {
      clearAwaitingSaveRecovery(task.id);
      pausedRunners.delete(task.id);
      settleTask(task.id, () =>
        downloadQueueStorage.updateTask(task.id, {
          status: 'error',
          error,
          isFileDownloading: false,
          chromeDownloadId: undefined,
        }),
      );
      chrome.runtime.sendMessage({ type: 'download-task-error', taskId: task.id, error }).catch(() => {});
    },
  });
}

// ---------------------------------------------------------------------------
// MP4 direct download (fetch + DNR + OPFS, same pipeline as m3u8)
// ---------------------------------------------------------------------------

async function openDownloadItem(message: any, sendResponse: (response?: any) => void) {
  try {
    const { url, fileName } = message;
    let items: chrome.downloads.DownloadItem[] = [];

    if (url) {
      items = await chrome.downloads.search({ url });
    }

    if (!items.length && fileName) {
      items = await chrome.downloads.search({ query: [fileName] });
    }

    if (!items.length) {
      sendResponse({ success: false, error: '未找到对应的下载记录' });
      return;
    }

    chrome.downloads.show(items[0].id);
    sendResponse({ success: true });
  } catch (error: any) {
    console.error('[background] openDownloadItem error:', error);
    sendResponse({ success: false, error: error?.message || '打开下载记录失败' });
  }
}

