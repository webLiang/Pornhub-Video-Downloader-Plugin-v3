import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DownloadQueueState, DownloadTaskInput } from './downloadQueueStorage';

const episode = (episode: number, id = '17366'): DownloadTaskInput => ({
  huangguoEpisode: { id, episode },
  resolveOnStart: true,
  fileName: `Example 第${String(episode).padStart(2, '0')}集`,
  format: 'm3u8',
  pageUrl: `https://huangguoai.com/video/${id}/ep-${episode}/`,
  url: '',
});

let persisted: DownloadQueueState;
const local = {
  get: vi.fn(async () => ({ downloadQueueState: structuredClone(persisted) })),
  set: vi.fn(async ({ downloadQueueState }: { downloadQueueState: DownloadQueueState }) => {
    persisted = structuredClone(downloadQueueState);
  }),
  onChanged: { addListener: vi.fn() },
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  persisted = { tasks: [] };
  vi.stubGlobal('chrome', { storage: { local } });
});

afterEach(() => vi.unstubAllGlobals());

describe('download queue', () => {
  test('appends the whole series in order in one write with independent OPFS files', async () => {
    const { default: queue, buildOpfsFileNameForTask } = await import('./downloadQueueStorage');
    const batch = Array.from({ length: 105 }, (_, i) => episode(i + 1));
    const ids = await queue.enqueueMany(batch);
    expect(local.set).toHaveBeenCalledTimes(1);
    expect(new Set(ids).size).toBe(batch.length);
    expect(persisted.tasks.map(task => task.id)).toEqual(ids);
    expect(persisted.tasks.map(task => task.huangguoEpisode.episode)).toEqual(
      batch.map(task => task.huangguoEpisode.episode),
    );
    expect(persisted.tasks[0]).toMatchObject({
      ...batch[0],
      status: 'queued',
      progress: 0,
      opfsCacheFileName: `vd-ext-${ids[0]}.ts`,
    });
    expect(buildOpfsFileNameForTask(ids[0], 'mp4')).toBe(`vd-ext-${ids[0]}.mp4`);
    expect(await queue.enqueueMany(batch)).toEqual([]);
    expect(local.set).toHaveBeenCalledTimes(1);
  });

  test('deduplicates concurrent single and batch requests by series and episode, allowing failed tasks to retry', async () => {
    const { default: queue } = await import('./downloadQueueStorage');
    const single = { ...episode(1), resolveOnStart: false, url: 'https://cdn.example/1.m3u8?key=old' };
    const [first, added, again] = await Promise.all([
      queue.enqueue(single),
      queue.enqueueMany([episode(1), episode(2), episode(2), episode(3), episode(1, '8248')]),
      queue.enqueue({ ...single, url: 'https://cdn.example/1.m3u8?key=new' }),
    ]);
    expect(again).toBe(first);
    expect(added).toHaveLength(3);
    expect(persisted.tasks.map(task => task.id)).toEqual([first, ...added]);
    expect(persisted.tasks[0]).toMatchObject(single);
    await Promise.all([
      queue.updateTask(first, { status: 'downloading' }),
      queue.updateTask(added[0], { status: 'paused' }),
      queue.updateTask(added[1], { status: 'error' }),
    ]);
    const [retry] = await queue.enqueueMany([episode(1), episode(2), episode(3)]);
    expect(retry).toBeTruthy();
    expect(persisted.tasks).toHaveLength(5);
    expect(persisted.tasks.at(-1)).toMatchObject({ id: retry, ...episode(3) });
    await queue.clearErrors();
    await queue.clearQueued();
    expect(persisted.tasks.map(task => task.id)).toEqual([first, added[0]]);
  });

  test('claims only a still-queued row even when clearing and starting race', async () => {
    const { default: queue } = await import('./downloadQueueStorage');
    const [active, waiting] = await queue.enqueueMany([episode(1), episode(2)]);
    const claim = (id: string) => queue.updateTask(id, { status: 'downloading' }, 'queued');
    expect(await claim(active)).toBe(true);
    expect(await claim(active)).toBe(false);
    const [, started] = await Promise.all([queue.clearQueued(), claim(waiting)]);
    expect(started).toBe(false);
    expect(persisted.tasks.map(t => t.id)).toEqual([active]);
  });

  test('keeps existing tasks when the initial cache read is delayed and a stale change event arrives', async () => {
    let release: () => void;
    local.get.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          release = () => resolve({ downloadQueueState: { tasks: [] } });
        }),
    );
    const { default: queue } = await import('./downloadQueueStorage');
    persisted.tasks.push({
      id: 'other',
      url: 'https://cdn.example/sample.mp4',
      fileName: 'other',
      format: 'mp4',
      status: 'downloading',
      progress: 0,
      createdAt: 1,
      finishNum: 0,
      targetSegment: 1,
      errorNum: 0,
    });
    await queue.enqueueMany([episode(1), episode(2)]);
    release();
    await local.onChanged.addListener.mock.calls[0][0]({ downloadQueueState: { newValue: { tasks: [] } } });
    await queue.updateTask('other', { progress: 42 });
    expect(persisted.tasks).toHaveLength(3);
    expect(persisted.tasks[0]).toMatchObject({ id: 'other', progress: 42 });
  });

  test('coalesces progress while a write is pending and serializes removals, queue reads and new tasks', async () => {
    const { default: queue } = await import('./downloadQueueStorage');
    const [first, second] = await queue.enqueueMany([episode(1), episode(2)]);
    let release: () => void;
    local.set.mockImplementationOnce(
      ({ downloadQueueState }) =>
        new Promise(resolve => {
          release = () => {
            persisted = downloadQueueState;
            resolve();
          };
        }),
    );
    const writing = queue.updateTask(first, { status: 'downloading' });
    await vi.waitFor(() => expect(release).toBeDefined());
    const progress = Array.from({ length: 100 }, (_, i) => queue.updateTask(first, { progress: i + 1 }));
    const removed = queue.removeTask(second);
    const added = queue.enqueueMany([episode(3), episode(4)]);
    const reading = queue.get();
    release();
    await Promise.all([writing, ...progress, removed]);
    const { tasks } = await reading;
    expect(tasks.map(t => t.id)).toEqual([first, ...(await added)]);
    expect(tasks[0]).toMatchObject({ id: first, status: 'downloading', progress: 100 });
    expect(local.set).toHaveBeenCalledTimes(3);
  });

  test('recovers after a rejected write without restoring uncommitted queue entries', async () => {
    const { default: queue } = await import('./downloadQueueStorage');
    local.set.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(queue.enqueueMany([episode(1), episode(2)])).rejects.toThrow('storage unavailable');
    const ordinary: DownloadTaskInput = { url: 'https://cdn.example/sample.mp4', fileName: 'other', format: 'mp4' };
    const id = await queue.enqueue(ordinary);
    expect(persisted.tasks).toHaveLength(1);
    expect(persisted.tasks[0]).toMatchObject({ id, ...ordinary, targetSegment: 1 });
  });
});
