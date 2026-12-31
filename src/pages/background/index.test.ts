import type { HuangguoSeries } from '@pages/content/injected/sites/huangguo/getUrls';
import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from 'vitest';

/** Queue row kept by the download-queue storage mock. */
type TaskRecord = {
  id?: string;
  url?: string;
  fileName?: string;
  format?: string;
  status?: string;
  pageUrl?: string;
  progress?: number;
  finishNum?: number;
  targetSegment?: number;
  errorNum?: number;
  createdAt?: number;
  error?: string;
  opfsCacheFileName?: string;
  huangguoEpisode?: { id: string; episode: number };
  resolveOnStart?: boolean;
  cachedSegments?: number;
  partialExport?: boolean;
  missingSegments?: number;
  isFileDownloading?: boolean;
  retriesExhausted?: boolean;
  retryAttempt?: number;
};

/** Progress payload the fake HLS runner reports to the background. */
type ProgressPayload = {
  progress: number;
  finishNum: number;
  targetSegment: number;
  errorNum: number;
  partial?: boolean;
  retriesExhausted?: boolean;
  retryAttempt?: number;
  maxSegmentAttempts?: number;
};

/** Callbacks the background passes into the HLS downloader. */
type RunnerOptions = {
  onProgress: (payload: ProgressPayload) => void;
  onError: (message: string) => void;
  onComplete: (payload: {
    fileName: string;
    partial?: boolean;
    missingSegments?: number;
    totalSegments?: number;
  }) => void;
};

/** Minimal HLS runner the background tests drive directly. */
type FakeRunner = {
  options: RunnerOptions;
  start: Mock;
  pauseSoft: Mock;
  resume: Mock;
  updateSource: Mock;
  destroy: Mock;
  savePartial: Mock;
};

/** Runtime message accepted by the background listener. */
type QueueMessage = {
  series?: HuangguoSeries;
  type?: string;
  taskId?: string;
  url?: string;
  fileName?: string;
  format?: string;
  pageUrl?: string;
};

/** Reply the listener sends back to the popup. */
type MessageResult = {
  success?: boolean;
  id?: string;
  error?: string;
  queued?: boolean;
  added?: number;
};

/** Chrome APIs the partial-export test patches after the background loads. */
type ChromeHarness = {
  offscreen: {
    Reason: { BLOBS: string };
    createDocument: Mock;
  };
  runtime: { sendMessage: Mock };
  downloads: {
    download: Mock;
    onChanged: { addListener: Mock };
  };
};

type MessageListener = (message: QueueMessage, sender: unknown, respond: (result: MessageResult) => void) => unknown;

const fixture = vi.hoisted(() => ({
  tasks: [] as TaskRecord[],
  runners: [] as FakeRunner[],
  listener: null as MessageListener | null,
  settings: { maxMissingPercent: 10, maxActiveTasks: undefined as number | undefined },
  settingsListeners: [] as Array<() => void>,
  container: 'ts',
  addRecord: vi.fn().mockResolvedValue(undefined),
  removeOpfs: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('virtual:reload-on-update-in-background-script', () => ({ default: vi.fn() }));
vi.mock('webextension-polyfill', () => ({}));
vi.mock('./utils/dist/m3u8-downloader-core.obf', () => ({
  /** Records each constructed HLS downloader so tests can drive pause, resume, and partial save. */
  default: class {
    options: RunnerOptions;
    start = vi.fn();
    pauseSoft = vi.fn().mockResolvedValue(undefined);
    resume = vi.fn();
    updateSource = vi.fn().mockResolvedValue(undefined);
    destroy = vi.fn();
    savePartial = vi.fn().mockResolvedValue(undefined);
    constructor(options: RunnerOptions) {
      this.options = options;
      fixture.runners.push(this);
    }
  },
}));
vi.mock('./utils/dist/mp4-downloader.obf', () => ({ default: class {} }));
vi.mock('./utils/video-download-core/opfs-task-cache', () => ({
  opfsFileExists: vi.fn().mockResolvedValue(true),
  removeOpfsFileByName: fixture.removeOpfs,
  detectOpfsContainer: vi.fn(async () => fixture.container),
  getOpfsExportFormat: (container: string) =>
    container === 'mp4' ? { extension: 'mp4', mimeType: 'video/mp4' } : { extension: 'ts', mimeType: 'video/MP2T' },
}));
vi.mock('@src/shared/storages/m3u8DownloadStorage', () => ({ default: { get: vi.fn() } }));
vi.mock('@src/shared/storages/downloadHistoryStorage', () => ({ default: { addRecord: fixture.addRecord } }));
vi.mock('@src/shared/storages/downloadQueueStorage', () => {
  const enqueue = async (task: Partial<TaskRecord>) => {
    const id = `task-${fixture.tasks.length + 1}`;
    fixture.tasks.push({
      ...task,
      id,
      status: 'queued',
      createdAt: Date.now(),
      progress: 0,
      finishNum: 0,
      targetSegment: 0,
      errorNum: 0,
      opfsCacheFileName: `${id}.ts`,
    });
    return id;
  };
  return {
    buildOpfsFileNameForTask: (id: string) => `${id}.ts`,
    default: {
      get: async () => ({ tasks: fixture.tasks }),
      enqueue,
      enqueueMany: async (tasks: TaskRecord[]) => Promise.all(tasks.map(enqueue)),
      updateTask: async (id: string, patch: Partial<TaskRecord>, expected?: string) => {
        if (!fixture.tasks.some(task => task.id === id && (!expected || task.status === expected))) return false;
        fixture.tasks = fixture.tasks.map(task => (task.id === id ? { ...task, ...patch } : task));
        return true;
      },
      removeTask: async (id: string) => {
        fixture.tasks = fixture.tasks.filter(task => task.id !== id);
      },
      clearQueued: async () => {
        fixture.tasks = fixture.tasks.filter(task => task.status !== 'queued');
      },
      clearErrors: vi.fn(),
    },
  };
});
vi.mock('@src/shared/storages/downloadSettingsStorage', () => ({
  default: {
    get: async () => fixture.settings,
    subscribe: (listener: () => void) => {
      fixture.settingsListeners.push(listener);
      return () => {
        fixture.settingsListeners = fixture.settingsListeners.filter(item => item !== listener);
      };
    },
  },
  getDownloadSubdir: async () => '',
  getMaxMissingPercent: (settings: { maxMissingPercent?: number } = fixture.settings) =>
    settings.maxMissingPercent ?? 10,
  /** Mirror the 1–6 clamp so queue tests can change the saved limit. */
  getMaxActiveTasks: (settings: { maxActiveTasks?: number } = fixture.settings) => {
    const value = settings.maxActiveTasks;
    if (typeof value !== 'number' || !Number.isFinite(value)) return 6;
    return Math.min(6, Math.max(1, Math.round(value)));
  },
  withDownloadSubdir: (basename: string) => basename,
}));
vi.mock('@src/shared/utils/downloadFilenameFix', () => ({
  bindPendingDownloadId: vi.fn(),
  clearPendingBlobFilename: vi.fn(),
  setPendingBlobFilename: vi.fn(),
}));

/** Drain queued promise callbacks after a message or runner event. */
async function flush() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

/**
 * Deliver one runtime message to the background listener.
 * @param input Queue message payload.
 * @returns The listener's reply, if it called the response callback.
 */
async function message(input: QueueMessage) {
  let result: MessageResult | undefined;
  fixture.listener!(input, {}, value => {
    result = value;
  });
  await flush();
  return result;
}

/** Enqueue one sample HLS task and return its id plus the constructed runner. */
async function enqueue() {
  const result = await message({
    type: 'download-queue-enqueue',
    url: 'https://cdn.example.test/video.m3u8',
    fileName: 'sample',
    format: 'm3u8',
    pageUrl: 'https://example.test/watch',
  });
  expect(result.success).toBe(true);
  await flush();
  return { id: result.id as string, runner: fixture.runners[0] };
}

beforeEach(async () => {
  vi.resetModules();
  fixture.tasks = [];
  fixture.runners = [];
  fixture.listener = null;
  fixture.settings = { maxMissingPercent: 10, maxActiveTasks: undefined };
  fixture.settingsListeners = [];
  fixture.container = 'ts';
  fixture.addRecord.mockClear();
  fixture.removeOpfs.mockClear();
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: {
        addListener: vi.fn(listener => {
          fixture.listener = listener;
        }),
      },
      sendMessage: vi.fn().mockResolvedValue({}),
    },
    downloads: {
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      search: vi.fn().mockResolvedValue([]),
    },
  });
  await import('./index');
  await flush();
});

describe('download queue recovery integration', () => {
  test('reports a failed pause as paused and retains its runner', async () => {
    const { id, runner } = await enqueue();
    runner.pauseSoft.mockRejectedValueOnce(new Error('Cannot commit cache'));
    expect((await message({ type: 'download-queue-pause', taskId: id }))?.success).toBe(false);
    expect(fixture.tasks[0]).toMatchObject({ status: 'paused', error: 'Cannot commit cache' });
    expect(runner.destroy).not.toHaveBeenCalled();
    expect((await message({ type: 'download-queue-resume', taskId: id }))?.success).toBe(true);
  });

  test('prevents resuming a prepared partial export after a failed save', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 90, finishNum: 9, targetSegment: 10, errorNum: 1, partial: true });
    runner.options.onError('Save interrupted');
    await flush();
    expect((await message({ type: 'download-queue-resume', taskId: id }))?.success).toBe(false);
    expect(runner.resume).not.toHaveBeenCalled();
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(true);
  });

  test('exports only committed segments after restart with the detected MP4 container and partial metadata', async () => {
    fixture.container = 'mp4';
    fixture.tasks.push({
      id: 'recovered',
      url: 'https://cdn.example.test/video.m3u8',
      fileName: 'sample',
      format: 'm3u8',
      status: 'paused',
      finishNum: 9,
      targetSegment: 10,
      cachedSegments: 2,
      opfsCacheFileName: 'recovered.ts',
      pageUrl: 'https://example.test/watch',
    });
    const chromeMock = chrome as unknown as ChromeHarness;
    chromeMock.offscreen = { Reason: { BLOBS: 'BLOBS' }, createDocument: vi.fn().mockResolvedValue(undefined) };
    chromeMock.runtime.sendMessage.mockResolvedValue({ ok: true, blobUrl: 'blob:recovered' });
    chromeMock.downloads.download = vi.fn((_options, callback) => callback(23));
    expect((await message({ type: 'download-queue-save-partial', taskId: 'recovered' }))?.success).toBe(true);
    await flush();
    expect(chromeMock.downloads.download).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'sample-partial.mp4' }),
      expect.any(Function),
    );
    expect(fixture.tasks[0]).toMatchObject({ partialExport: true, missingSegments: 8, isFileDownloading: true });
    chromeMock.downloads.onChanged.addListener.mock.calls.at(-1)[0]({ id: 23, state: { current: 'complete' } });
    await flush();
    expect(fixture.addRecord).toHaveBeenCalledWith(
      'sample-partial.mp4',
      'https://cdn.example.test/video.m3u8',
      'https://example.test/watch',
      { partial: true, missingSegments: 8, totalSegments: 10 },
    );
  });

  test('passes the configured missing-segment tolerance to new HLS tasks', async () => {
    const { runner } = await enqueue();
    expect(runner.start).toHaveBeenCalledWith(
      'https://cdn.example.test/video.m3u8',
      expect.objectContaining({ maxMissingRatio: 0.1 }),
    );
  });

  test('preserves strict mode when missing-segment tolerance is zero', async () => {
    fixture.settings.maxMissingPercent = 0;
    const { runner } = await enqueue();
    expect(runner.start).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ maxMissingRatio: 0 }));
  });

  test('exports downloaded segments from an active task', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 90, finishNum: 9, targetSegment: 10, errorNum: 1 });
    await flush();
    const result = await message({ type: 'download-queue-save-partial', taskId: id });
    expect(result?.success).toBe(true);
    expect(runner.savePartial).toHaveBeenCalledOnce();
  });

  test('exports downloaded segments from a paused task', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 80, finishNum: 8, targetSegment: 10, errorNum: 0 });
    await flush();
    expect((await message({ type: 'download-queue-pause', taskId: id }))?.success).toBe(true);
    expect(fixture.tasks[0].status).toBe('paused');
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(true);
    expect(runner.savePartial).toHaveBeenCalledOnce();
  });

  test('retains the runner and cached bytes after an HLS error', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 80, finishNum: 8, targetSegment: 10, errorNum: 2 });
    runner.options.onError('Temporary save failure');
    await flush();
    expect(runner.destroy).not.toHaveBeenCalled();
    expect(fixture.removeOpfs).not.toHaveBeenCalled();
    expect(fixture.tasks[0].status).toBe('paused');
    expect((await message({ type: 'download-queue-resume', taskId: id }))?.success).toBe(true);
    expect(runner.resume).toHaveBeenCalledOnce();
  });

  test('keeps partial-save failures recoverable for another export', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 80, finishNum: 8, targetSegment: 10, errorNum: 2 });
    await flush();
    runner.savePartial.mockRejectedValueOnce(new Error('Disk unavailable'));
    // The popup gets an acceptance response while the browser save runs asynchronously.
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(true);
    expect(fixture.tasks[0].status).toBe('paused');
    expect(fixture.tasks[0].error).toBe('Disk unavailable');
    expect(runner.destroy).not.toHaveBeenCalled();
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(true);
    expect(runner.savePartial).toHaveBeenCalledTimes(2);
  });

  test('rejects another export while a save is already pending', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({ progress: 90, finishNum: 9, targetSegment: 10, errorNum: 1 });
    runner.savePartial.mockReturnValue(new Promise(() => {}));
    await flush();
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(true);
    expect((await message({ type: 'download-queue-pause', taskId: id }))?.success).toBe(false);
    expect((await message({ type: 'download-queue-save-partial', taskId: id }))?.success).toBe(false);
    expect(runner.savePartial).toHaveBeenCalledOnce();
  });

  test('records the partial filename and missing segment counts after completion', async () => {
    const { runner } = await enqueue();
    runner.options.onComplete({
      fileName: 'sample-partial.ts',
      partial: true,
      missingSegments: 1,
      totalSegments: 10,
    });
    await flush();
    expect(fixture.addRecord).toHaveBeenCalledWith(
      'sample-partial.ts',
      'https://cdn.example.test/video.m3u8',
      'https://example.test/watch',
      { partial: true, missingSegments: 1, totalSegments: 10 },
    );
    expect(fixture.tasks).toHaveLength(0);
  });

  test('retains exhausted retry state so users can resume or export', async () => {
    const { id, runner } = await enqueue();
    runner.options.onProgress({
      progress: 80,
      finishNum: 8,
      targetSegment: 10,
      errorNum: 2,
      retriesExhausted: true,
      retryAttempt: 4,
      maxSegmentAttempts: 4,
    });
    runner.options.onError('Retry limit reached');
    await flush();
    expect(fixture.tasks[0]).toMatchObject({ status: 'paused', retriesExhausted: true, retryAttempt: 4 });
    expect((await message({ type: 'download-queue-resume', taskId: id }))?.success).toBe(true);
    expect(fixture.tasks[0]).toMatchObject({ status: 'downloading', retriesExhausted: false });
    expect(runner.resume).toHaveBeenCalledOnce();
  });

  test('serializes delete behind a pending pause without resurrecting the task', async () => {
    const { id, runner } = await enqueue();
    let finishPause!: () => void;
    runner.pauseSoft.mockReturnValue(
      new Promise<void>(resolve => {
        finishPause = resolve;
      }),
    );
    const pauseResponse = vi.fn();
    const deleteResponse = vi.fn();
    fixture.listener!({ type: 'download-queue-pause', taskId: id }, {}, pauseResponse);
    await flush();
    fixture.listener!({ type: 'download-queue-delete', taskId: id }, {}, deleteResponse);
    await flush();
    expect(runner.destroy).not.toHaveBeenCalled();
    finishPause();
    await flush();
    expect(pauseResponse).toHaveBeenCalledWith({ success: true });
    expect(deleteResponse).toHaveBeenCalledWith({ success: true });
    expect(fixture.tasks).toHaveLength(0);
    expect((await message({ type: 'download-queue-resume', taskId: id }))?.success).toBe(false);
    expect(runner.resume).not.toHaveBeenCalled();
  });

  test('keeps later videos queued until the active one finishes when the limit is 1', async () => {
    fixture.settings.maxActiveTasks = 1;
    const first = await enqueue();
    await message({
      type: 'download-queue-enqueue',
      url: 'https://cdn.example.test/other.m3u8',
      fileName: 'other',
      format: 'm3u8',
    });
    expect(fixture.tasks.map(task => task.status)).toEqual(['downloading', 'queued']);
    expect(fixture.runners).toHaveLength(1);
    first.runner.options.onComplete({ fileName: 'sample.ts' });
    await flush();
    expect(fixture.tasks).toEqual([expect.objectContaining({ id: 'task-2', status: 'downloading' })]);
    expect(fixture.runners).toHaveLength(2);
  });

  test('starts the next video after the active download fails', async () => {
    fixture.settings.maxActiveTasks = 1;
    const first = await enqueue();
    await message({
      type: 'download-queue-enqueue',
      url: 'https://cdn.example.test/other.m3u8',
      fileName: 'other',
      format: 'm3u8',
    });
    first.runner.options.onError('Network down');
    await flush();
    expect(fixture.tasks[0]).toMatchObject({ id: 'task-1', status: 'error' });
    expect(fixture.tasks[1]).toMatchObject({ id: 'task-2', status: 'downloading' });
  });

  test('starts the next video when a partial download fails and stays paused', async () => {
    fixture.settings.maxActiveTasks = 1;
    const first = await enqueue();
    await message({
      type: 'download-queue-enqueue',
      url: 'https://cdn.example.test/other.m3u8',
      fileName: 'other',
      format: 'm3u8',
    });
    first.runner.options.onProgress({ progress: 40, finishNum: 4, targetSegment: 10, errorNum: 1 });
    first.runner.options.onError('Segment failed');
    await flush();
    expect(fixture.tasks[0]).toMatchObject({ id: 'task-1', status: 'paused' });
    expect(fixture.tasks[1]).toMatchObject({ id: 'task-2', status: 'downloading' });
    expect(first.runner.destroy).not.toHaveBeenCalled();
  });

  test('resumes a paused video after the active download finishes when the limit is full', async () => {
    fixture.settings.maxActiveTasks = 1;
    const first = await enqueue();
    await message({
      type: 'download-queue-enqueue',
      url: 'https://cdn.example.test/other.m3u8',
      fileName: 'other',
      format: 'm3u8',
    });
    expect((await message({ type: 'download-queue-pause', taskId: first.id }))?.success).toBe(true);
    await flush();
    expect(fixture.tasks.find(task => task.id === 'task-2')?.status).toBe('downloading');
    expect(await message({ type: 'download-queue-resume', taskId: first.id })).toMatchObject({
      success: true,
      queued: true,
    });
    expect(first.runner.resume).not.toHaveBeenCalled();
    expect(fixture.tasks.find(task => task.id === first.id)?.status).toBe('queued');
    fixture.runners[1].options.onComplete({ fileName: 'other.ts' });
    await flush();
    expect(first.runner.resume).toHaveBeenCalledOnce();
    expect(fixture.tasks.find(task => task.id === first.id)?.status).toBe('downloading');
  });

  test('starts waiting videos when the simultaneous limit increases', async () => {
    fixture.settings.maxActiveTasks = 1;
    await enqueue();
    await message({
      type: 'download-queue-enqueue',
      url: 'https://cdn.example.test/other.m3u8',
      fileName: 'other',
      format: 'm3u8',
    });
    expect(fixture.runners).toHaveLength(1);
    fixture.settings.maxActiveTasks = 2;
    fixture.settingsListeners.forEach(listener => listener());
    await flush();
    expect(fixture.runners).toHaveLength(2);
    expect(fixture.tasks.every(task => task.status === 'downloading')).toBe(true);
  });
});

describe('Huangguo series scheduling', () => {
  const batch = {
    type: 'download-queue-enqueue-huangguo',
    pageUrl: 'https://huangguoai.com/video/8248/ep-2/',
    series: { id: '8248', title: 'Drama', currentEpisode: 2, episodes: [3, 2, 1] },
  };
  const playback = vi.fn();

  beforeEach(() => {
    fixture.settings.maxActiveTasks = 1;
    playback.mockReset().mockImplementation(async (url: string) => {
      const ep = Number(url.split('/').at(-2));
      const main = `https://cdn.example/${ep}.m3u8?signature=${playback.mock.calls.length}`;
      const data = { id: '8248', ep, manifest_method: 'GET', streams: { main } };
      return { ok: true, json: async () => ({ status: 1, data }) };
    });
    vi.stubGlobal('fetch', playback);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('reserves only free slots and fetches a fresh signature as each episode starts', async () => {
    fixture.settings.maxActiveTasks = 2;
    expect(await message(batch)).toEqual({ success: true, added: 3 });
    expect(playback).toHaveBeenCalledTimes(2);
    expect(fixture.tasks.map(t => t.status)).toEqual(['downloading', 'downloading', 'queued']);
    expect(fixture.tasks[2]).toMatchObject({ url: '', fileName: 'Drama 第03集' });
    fixture.runners[1].options.onComplete({ fileName: 'Drama 第02集.ts' });
    await flush();
    expect(playback).toHaveBeenCalledTimes(3);
    expect(fixture.runners[2].start).toHaveBeenCalledWith(
      'https://cdn.example/3.m3u8?signature=3',
      expect.objectContaining({
        headers: { Origin: 'https://huangguoai.com', Referer: 'https://huangguoai.com/video/8248/ep-3/' },
      }),
    );
  });

  test('skips an unavailable episode and keeps the next slot busy', async () => {
    playback.mockResolvedValueOnce({ ok: false, status: 403 });
    await message(batch);
    await flush();
    expect(fixture.tasks.map(t => t.status)).toEqual(['error', 'downloading', 'queued']);
    expect(fixture.runners[0].start).toHaveBeenCalledWith(expect.stringContaining('/2.m3u8'), expect.anything());
  });

  test('a timed-out request releases its slot', async () => {
    vi.useFakeTimers();
    playback.mockImplementationOnce(
      (_url: string, { signal }: RequestInit) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    await message(batch);
    expect(fixture.runners).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(12001);
    expect(fixture.tasks.map(t => t.status)).toEqual(['error', 'downloading', 'queued']);
    expect(fixture.runners).toHaveLength(1);
  });

  test.each(['delete', 'pause'])('ignores a late response after %s while resolving playback', async action => {
    let finish: () => void;
    playback.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = () =>
            resolve({
              ok: true,
              json: async () => ({
                status: 1,
                data: {
                  id: '8248',
                  ep: 1,
                  manifest_method: 'GET',
                  streams: { main: 'https://cdn.example/stale.m3u8' },
                },
              }),
            });
        }),
    );
    await message(batch);
    const taskId = fixture.tasks[0].id;
    expect(await message({ type: 'download-queue-' + action, taskId })).toMatchObject({ success: true });
    expect(playback.mock.calls[0][1].signal.aborted).toBe(true);
    finish();
    await flush();
    expect(fixture.runners).toHaveLength(1);
    expect(fixture.runners[0].start).toHaveBeenCalledWith(expect.stringContaining('/2.m3u8'), expect.anything());
    if (action === 'delete') {
      expect(fixture.tasks.some(t => t.id === taskId)).toBe(false);
    } else {
      expect(fixture.tasks[0].status).toBe('paused');
      await message({ type: 'download-queue-resume', taskId });
      fixture.runners[0].options.onComplete({ fileName: 'Drama 第02集.ts' });
      await flush();
      expect(fixture.runners[1].start).toHaveBeenCalledWith(expect.stringContaining('/1.m3u8'), expect.anything());
    }
  });

  test('refreshes the source on resume without discarding the paused runner', async () => {
    await message(batch);
    const taskId = fixture.tasks[0].id;
    const first = fixture.runners[0];
    await message({ type: 'download-queue-pause', taskId });
    await message({ type: 'download-queue-resume', taskId });
    expect(first.resume).not.toHaveBeenCalled();
    fixture.runners[1].options.onComplete({ fileName: 'Drama 第02集.ts' });
    await flush();
    expect(first.updateSource).toHaveBeenCalledWith('https://cdn.example/1.m3u8?signature=3', expect.anything());
    expect(first.resume).toHaveBeenCalledOnce();
    expect(fixture.runners).toHaveLength(2);
  });

  test('does not restart an aborted task while its cache is being deleted', async () => {
    let finishCleanup!: () => void;
    fixture.removeOpfs.mockImplementationOnce(() => new Promise<void>(resolve => (finishCleanup = resolve)));
    playback.mockImplementationOnce(
      (_url: string, { signal }: RequestInit) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    );
    await message(batch);
    const taskId = fixture.tasks[0].id;
    const reply = vi.fn();
    fixture.listener!({ type: 'download-queue-delete', taskId }, {}, reply);
    await flush();
    expect(reply).not.toHaveBeenCalled();
    expect(playback.mock.calls.filter(([url]) => url.includes('episodes/1/'))).toHaveLength(1);
    finishCleanup();
    await flush();
    expect(reply).toHaveBeenCalledWith({ success: true });
    expect(fixture.tasks.map(t => t.status)).toEqual(['downloading', 'queued']);
  });

  test('clearing waiting episodes also destroys a paused runner that was queued for resume', async () => {
    await message(batch);
    const taskId = fixture.tasks[0].id;
    await message({ type: 'download-queue-pause', taskId });
    await message({ type: 'download-queue-resume', taskId });
    await message({ type: 'download-queue-clear-queued' });
    expect(fixture.runners[0].destroy).toHaveBeenCalledWith(true);
    expect(fixture.tasks.map(t => t.huangguoEpisode?.episode)).toEqual([2]);
  });

  test('refreshes a stale signature after a worker restart without needing the original tab', async () => {
    await message(batch);
    expect(fixture.tasks[0].url).toContain('signature=1');
    vi.resetModules();
    await import('./index');
    await flush();
    expect(fixture.tasks[0].url).toContain('signature=2');
    expect(fixture.tasks.slice(1).every(t => t.status === 'queued' && !t.url)).toBe(true);
  });
});
