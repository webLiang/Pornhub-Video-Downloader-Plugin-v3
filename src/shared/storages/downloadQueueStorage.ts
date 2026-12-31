import { BaseStorage, createStorage, StorageType } from '@src/shared/storages/base';

export type DownloadTaskStatus = 'queued' | 'downloading' | 'paused' | 'error';

export type DownloadTaskFormat = 'm3u8' | 'mp4' | 'webm';

export type DownloadTask = {
  id: string;
  url: string;
  fileName: string;
  format: DownloadTaskFormat;
  /** Quality label, e.g. 720p or 240 */
  quality?: string;
  /** Page URL where the download was started */
  pageUrl?: string;
  /** Identifies an episode even when the site's signed URL changes. */
  huangguoEpisode?: { id: string; episode: number };
  /** Batch tasks request fresh playback data when a download slot opens. */
  resolveOnStart?: boolean;
  status: DownloadTaskStatus;
  createdAt: number;
  startedAt?: number;

  progress: number; // 0-100
  error?: string;

  // segment based progress (m3u8) or a single file (mp4/webm)
  finishNum: number;
  targetSegment: number;
  errorNum: number;
  retriesExhausted?: boolean;
  retryAttempt?: number;
  maxSegmentAttempts?: number;
  /** Export may contain gaps; never present it as a complete copy. */
  partialExport?: boolean;
  missingSegments?: number;
  /** Actual prepared output filename, including extension and partial marker. */
  exportFileName?: string;

  // file saving stage progress (mp4 or merged file)
  fileDownloadProgress?: number; // 0-100
  /** True while waiting for chrome.downloads to finish (incl. Save As prompt). */
  isFileDownloading?: boolean;
  /** chrome.downloads item id while in the Save As / write-to-disk phase */
  chromeDownloadId?: number;

  // used to attach correct headers for fetch requests in background
  headers?: Record<string, string>;
  /** Alternate HLS renditions used only when a segment is persistently unavailable. */
  fallbackUrls?: string[];

  /** Deterministic OPFS blob name for this task (set on enqueue) */
  opfsCacheFileName?: string;
  /** MP4 partial OPFS size for Range resume (bytes written before pause) */
  cachedBytes?: number;
  /** Successfully committed HLS segments; memory-only buffers are excluded. */
  cachedSegments?: number;

  /** Cumulative bytes fetched from network (for speed display) */
  fetchedBytes?: number;
  /** Human-readable download speed, e.g. "1.2 MB/s" */
  downloadSpeed?: string;
};

type DownloadQueueState = {
  tasks: DownloadTask[];
};

const defaultState: DownloadQueueState = { tasks: [] };

export type DownloadTaskInput = Omit<
  DownloadTask,
  'id' | 'status' | 'createdAt' | 'progress' | 'finishNum' | 'targetSegment' | 'errorNum'
>;

type DownloadQueueStorage = BaseStorage<DownloadQueueState> & {
  enqueue: (task: DownloadTaskInput) => Promise<string>;
  enqueueMany: (tasks: DownloadTaskInput[]) => Promise<string[]>;
  updateTask: (id: string, patch: Partial<DownloadTask>, expected?: DownloadTaskStatus) => Promise<boolean>;
  removeTask: (id: string) => Promise<void>;
  clearQueued: () => Promise<void>;
  clearErrors: () => Promise<void>;
};

const storage = createStorage<DownloadQueueState>('downloadQueueState', defaultState, {
  storageType: StorageType.Local,
  liveUpdate: true,
});

type QueueUpdate = Parameters<DownloadQueueStorage['set']>[0];
let pendingUpdates: QueueUpdate[] = [];
let currentWrite = Promise.resolve();

/**
 * The service worker is the sole queue writer. Apply progress, deletion and enqueue
 * in call order, sharing one write for updates accumulated during the previous one.
 * Read committed state because the live cache may be cold or receive a delayed change.
 */
async function flushUpdates(): Promise<void> {
  const updates = pendingUpdates;
  pendingUpdates = [];
  const previous = await storage.get();
  let next = previous;
  for (const update of updates) {
    next = typeof update === 'function' ? await update(next) : update;
  }
  if (next !== previous) await storage.set(next);
}

function set(update: QueueUpdate): Promise<void> {
  pendingUpdates.push(update);
  if (pendingUpdates.length === 1) currentWrite = currentWrite.then(flushUpdates, flushUpdates);
  return currentWrite;
}

/** Same naming as video-download-core/opfs-task-cache (stable OPFS name per task). */
export function buildOpfsFileNameForTask(taskId: string, format: DownloadTaskFormat): string {
  const safe = taskId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = format === 'm3u8' ? 'ts' : format === 'webm' ? 'webm' : 'mp4';
  return `vd-ext-${safe}.${ext}`;
}

function episodeKey({ huangguoEpisode }: DownloadTaskInput): string | undefined {
  return huangguoEpisode && `${huangguoEpisode.id}:${huangguoEpisode.episode}`;
}

/** The single-task API returns a matching task id. Batch callers count only new tasks. */
async function enqueueTasks(inputs: DownloadTaskInput[], includeExisting: boolean): Promise<string[]> {
  const ids: string[] = [];
  await set(state => {
    const existing = new Map<string, string>();
    for (const task of state.tasks) {
      const key = episodeKey(task);
      if (key && task.status !== 'error') existing.set(key, task.id);
    }
    const added: DownloadTask[] = [];
    for (const task of inputs) {
      const key = episodeKey(task);
      const duplicate = key && existing.get(key);
      if (duplicate) {
        if (includeExisting) ids.push(duplicate);
        continue;
      }
      const id = crypto.randomUUID();
      ids.push(id);
      if (key) existing.set(key, id);
      added.push({
        id,
        url: task.url,
        fileName: task.fileName || '',
        format: task.format,
        quality: task.quality,
        pageUrl: task.pageUrl,
        huangguoEpisode: task.huangguoEpisode,
        resolveOnStart: task.resolveOnStart,
        headers: task.headers,
        fallbackUrls: task.fallbackUrls,
        status: 'queued',
        createdAt: Date.now(),
        progress: 0,
        finishNum: 0,
        targetSegment: task.format === 'm3u8' ? 0 : 1,
        errorNum: 0,
        opfsCacheFileName: buildOpfsFileNameForTask(id, task.format),
      });
    }
    return added.length ? { tasks: [...state.tasks, ...added] } : state;
  });
  return ids;
}

const downloadQueueStorage: DownloadQueueStorage = {
  ...storage,
  get: () => currentWrite.then(storage.get, storage.get),
  set,
  enqueue: async task => (await enqueueTasks([task], true))[0],
  enqueueMany: tasks => enqueueTasks(tasks, false),

  // Check the status inside the serialized write so a stale scheduler pass cannot
  // claim a task the user has already removed from the waiting queue.
  updateTask: async (id, patch, expected) => {
    let changed = false;
    await set(state => {
      const index = state.tasks.findIndex(task => task.id === id);
      if (index < 0 || (expected && state.tasks[index].status !== expected)) return state;
      const tasks = state.tasks.slice();
      tasks[index] = { ...tasks[index], ...patch };
      changed = true;
      return { tasks };
    });
    return changed;
  },

  removeTask: id => set(state => ({ tasks: state.tasks.filter(t => t.id !== id) })),

  clearQueued: () => set(state => ({ tasks: state.tasks.filter(t => t.status !== 'queued') })),

  clearErrors: () => set(state => ({ tasks: state.tasks.filter(t => t.status !== 'error') })),
};

export default downloadQueueStorage;
export type { DownloadQueueState };
