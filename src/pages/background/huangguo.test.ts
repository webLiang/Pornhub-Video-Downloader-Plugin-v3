import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadTask } from '@src/shared/storages/downloadQueueStorage';
import { buildSeriesTasks, resolveHuangguoTask } from './huangguo';

// Keep the queue's real OPFS naming helper without opening Chrome storage.
vi.mock('@src/shared/storages/base', () => ({ StorageType: { Local: 'local' }, createStorage: () => ({}) }));

const series = { id: '8248', title: 'Example/series', episodes: [10, 2, 1, 2], currentEpisode: 2 };
const origin = 'https://huangguoai.com';
const pageUrl = `${origin}/video/8248/ep-2/`;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock.mockReset());
});

afterEach(() => vi.unstubAllGlobals());

describe('Huangguo batch tasks', () => {
  it.each(['huangguoai.com', 'm.huangguoai.io', 'adihsppe.cc'])(
    'queues unique episodes in order without requesting or storing playback data on %s',
    domain => {
      const base = `https://${domain}`;
      const tasks = buildSeriesTasks(`${base}/detail/8248/ep-2/?from=search#player`, series);
      expect(tasks.map(task => task.fileName)).toEqual([
        'Example_series 第01集',
        'Example_series 第02集',
        'Example_series 第10集',
      ]);
      expect(tasks.map(task => task.pageUrl)).toEqual([
        `${base}/video/8248/`,
        `${base}/video/8248/ep-2/`,
        `${base}/video/8248/ep-10/`,
      ]);
      expect(tasks.map(task => task.huangguoEpisode)).toEqual([1, 2, 10].map(episode => ({ id: '8248', episode })));
      for (const task of tasks) {
        expect(task).toMatchObject({ resolveOnStart: true, url: '' });
        expect(task.headers).toBeUndefined();
      }
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    'http://huangguoai.com/video/8248/',
    'https://huangguoai.com.example.org/video/8248/',
    'https://otherhuangguoai.com/video/8248/',
    'https://user@huangguoai.com/video/8248/',
    'https://huangguoai.com:8080/video/8248/',
    `${origin}/video/8249/`,
    `${origin}/search/8248/`,
  ])('rejects an untrusted or mismatched source page %s', url => {
    expect(() => buildSeriesTasks(url, series)).toThrow();
  });

  it('rejects invalid IDs, blank titles and incomplete or invalid episode lists', () => {
    for (const id of ['0', '01', '9223372036854775808']) {
      expect(() => buildSeriesTasks(`${origin}/video/${id}/`, { ...series, id })).toThrow();
    }
    expect(() => buildSeriesTasks(pageUrl, { ...series, title: ' ' })).toThrow();
    for (const episodes of [[], [2, 2], [1, 3], [2, 0], [2, -1], [2, 1.5], [2, 2147483648]]) {
      expect(() => buildSeriesTasks(pageUrl, { ...series, episodes })).toThrow();
    }
  });
});

describe('Huangguo playback resolution', () => {
  const task: DownloadTask = {
    ...buildSeriesTasks(pageUrl, series)[1],
    id: 'task-2',
    status: 'downloading',
    createdAt: 1,
    progress: 25,
    finishNum: 2,
    targetSegment: 8,
    errorNum: 0,
    url: 'https://cdn.example/old.m3u8',
    headers: { 'x-old': 'expired' },
  };
  const signal = new AbortController().signal;
  const url = 'https://cdn.example/2.m3u8?signature=fresh';
  const data = { id: '8248', ep: 2, manifest_method: 'GET', streams: { main: url } };
  const cdn = { m3u8Enabled: true, authKey: 'x-cdn-auth', authValue: 'fresh', app: '150' };

  it('requests a fresh playlist with cancellation support and replaces expired headers on resume', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ status: 1, data: { ...data, cdn } }) });
    const result = await resolveHuangguoTask(task, signal);
    expect(fetchMock).toHaveBeenCalledWith(`${origin}/api/videos/8248/episodes/2/playback`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal,
    });
    expect(result).toEqual({
      url,
      format: 'm3u8',
      opfsCacheFileName: 'vd-ext-task-2.ts',
      targetSegment: 8,
      headers: { Origin: origin, Referer: pageUrl, 'x-cdn-auth': 'fresh', 'x-cdn-app': '150' },
    });
  });

  it('uses a single-file cache for MP4 and discards malformed CDN headers', async () => {
    const mp4 = 'https://cdn.example/2.mp4?signature=fresh';
    const media = { ...data, streams: { main: mp4 }, cdn: { ...cdn, authValue: 'bad\r\nvalue' } };
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ code: 200, data: media }) });
    expect(await resolveHuangguoTask(task, signal)).toEqual({
      url: mp4,
      format: 'mp4',
      opfsCacheFileName: 'vd-ext-task-2.mp4',
      targetSegment: 1,
      headers: { Origin: origin, Referer: pageUrl },
    });
  });

  it('revalidates the persisted origin, series and episode before contacting the site', async () => {
    for (const patch of [
      { pageUrl: 'https://example.org/video/8248/' },
      { huangguoEpisode: { id: '999', episode: 2 } },
      { huangguoEpisode: { id: '8248', episode: 0 } },
    ]) {
      await expect(resolveHuangguoTask({ ...task, ...patch }, signal)).rejects.toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never uses the old URL on HTTP errors, denied playback, mismatched IDs or invalid media', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });
    await expect(resolveHuangguoTask(task, signal)).rejects.toThrow('episode 2 unavailable');
    for (const body of [
      { status: 0, data },
      { status: 1, data: { ...data, id: '999' } },
      { status: 1, data: { ...data, ep: 3 } },
      { status: 1, data: { ...data, streams: { main: 'https://cdn.example/player.js' } } },
    ]) {
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => body });
      await expect(resolveHuangguoTask(task, signal)).rejects.toThrow('episode 2 unavailable');
    }
  });
});
