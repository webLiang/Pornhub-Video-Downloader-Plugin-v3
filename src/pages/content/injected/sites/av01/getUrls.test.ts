// @vitest-environment-options {"url":"https://www.av01.media/"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchTextPreferPage, fetchTextViaExtension } from '../shared/extFetch';

vi.mock('../shared/extFetch', () => ({
  fetchTextPreferPage: vi.fn(),
  fetchTextViaExtension: vi.fn(),
}));

const fetchPage = vi.mocked(fetchTextPreferPage);
const fetchExtension = vi.mocked(fetchTextViaExtension);
let getAv01Urls: typeof import('./getUrls').getAv01Urls;
let now: number;
let accessToken: string;

function signedToken(expiresAt: number): string {
  return `header.${btoa(JSON.stringify({ exp: expiresAt / 1000 }))}.signature`;
}

describe('AV01 resource sniffing', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.resetAllMocks();
    now = 1_800_000_000_000;
    accessToken = 'first';
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    history.replaceState(null, '', '/jp/video/1/first');
    fetchPage.mockImplementation(async url => {
      if (url.includes('/manifest/')) {
        return '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1200000,RESOLUTION=1280x720\n720p.m3u8\n';
      }
      const id = new URL(url).pathname.split('/').pop();
      return JSON.stringify({ id, title: `Video ${id}`, storage_base: `/video/${id}`, hls_layout: 1 });
    });
    fetchExtension.mockImplementation(async url => {
      if (url.includes('/edge/geo.js')) {
        return JSON.stringify({ token_v2: 'test-token', expires: '42', ip: '203.0.113.8' });
      }
      return JSON.stringify({ access_token: accessToken });
    });
    ({ getAv01Urls } = await import('./getUrls'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    history.replaceState(null, '', '/');
  });

  it('uses the current watch route after in-place navigation', async () => {
    expect((await getAv01Urls())[0]).toMatchObject({ title: 'Video 1' });

    history.pushState(null, '', '/jp/video/2/second');
    expect((await getAv01Urls())[0]).toMatchObject({
      title: 'Video 2',
      videoUrl: 'https://rental168.streamcdn.net/api/v1/videos/2/manifest/720p.m3u8?access_token=first',
    });

    history.pushState(null, '', '/jp/');
    expect(await getAv01Urls()).toEqual([]);
  });

  it('reuses a successful lookup when the popup reopens without more requests', async () => {
    const first = await getAv01Urls();
    fetchPage.mockClear();
    fetchExtension.mockClear();
    expect(await getAv01Urls()).toEqual(first);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(fetchExtension).not.toHaveBeenCalled();
  });

  it.each(['opaque', 'JWT'])('keeps a valid %s result in page memory beyond 60 seconds', async kind => {
    if (kind === 'JWT') accessToken = signedToken(now + 3_600_000);
    const first = await getAv01Urls();
    fetchPage.mockClear();
    fetchExtension.mockClear();
    accessToken = 'refreshed';
    now += kind === 'JWT' ? 600_000 : 86_400_000;
    expect(await getAv01Urls()).toEqual(first);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(fetchExtension).not.toHaveBeenCalled();
  });

  it('refreshes JWT URLs 15 seconds before their actual expiry', async () => {
    accessToken = signedToken(now + 40_000);
    const first = await getAv01Urls();
    accessToken = 'refreshed';
    now += 24_999;
    expect(await getAv01Urls()).toEqual(first);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    now += 1;
    expect((await getAv01Urls())[0].videoUrl).toContain('access_token=refreshed');
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it('does not cache a result whose signature is already near expiry', async () => {
    accessToken = signedToken(now + 10_000);
    await getAv01Urls();
    accessToken = 'refreshed';
    expect((await getAv01Urls())[0].videoUrl).toContain('access_token=refreshed');
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it('refreshes immediately when explicitly requested', async () => {
    expect((await getAv01Urls())[0].videoUrl).toContain('access_token=first');
    accessToken = 'refreshed';
    expect((await getAv01Urls({ forceRefresh: true }))[0].videoUrl).toContain('access_token=refreshed');
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it('refreshes when the pathname changes even if the numeric video id is unchanged', async () => {
    await getAv01Urls();
    history.pushState(null, '', '/en/video/1/updated');
    accessToken = 'refreshed';
    expect((await getAv01Urls())[0].videoUrl).toContain('access_token=refreshed');
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it('shares an in-flight normal lookup', async () => {
    let finishMetadata!: (text: string) => void;
    fetchPage.mockImplementationOnce(() => new Promise<string>(resolve => (finishMetadata = resolve)));
    const first = getAv01Urls();
    const duplicate = getAv01Urls();
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchExtension).toHaveBeenCalledTimes(1);
    finishMetadata(JSON.stringify({ id: 1, title: 'Video 1', storage_base: '/video/1', hls_layout: 1 }));
    expect(await duplicate).toEqual(await first);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchExtension).toHaveBeenCalledTimes(2);
  });

  it('shares requests for the same video and drops a result from a previous route', async () => {
    let finishMetadata!: (text: string) => void;
    fetchPage.mockImplementationOnce(() => new Promise<string>(resolve => (finishMetadata = resolve)));
    const pending = getAv01Urls();
    const duplicate = getAv01Urls();
    expect(fetchPage).toHaveBeenCalledTimes(1);

    history.pushState(null, '', '/jp/video/2/second');
    const current = getAv01Urls();
    finishMetadata(JSON.stringify({ id: 1, title: 'Video 1', storage_base: '/video/1', hls_layout: 1 }));

    expect(await pending).toEqual([]);
    expect(await duplicate).toEqual([]);
    expect((await current)[0]).toMatchObject({ title: 'Video 2' });
  });

  it('lets force refresh supersede an older lookup without late cache replacement', async () => {
    let finishOlder!: (text: string) => void;
    fetchPage.mockImplementationOnce(() => new Promise<string>(resolve => (finishOlder = resolve)));
    const older = getAv01Urls();
    const duplicate = getAv01Urls();
    accessToken = 'refreshed';
    const fresh = await getAv01Urls({ forceRefresh: true });
    expect(fresh[0].videoUrl).toContain('access_token=refreshed');
    finishOlder(JSON.stringify({ id: 1, title: 'Stale video', storage_base: '/video/1', hls_layout: 1 }));
    expect(await older).toEqual([]);
    expect(await duplicate).toEqual([]);
    fetchPage.mockClear();
    fetchExtension.mockClear();
    expect(await getAv01Urls()).toEqual(fresh);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(fetchExtension).not.toHaveBeenCalled();
  });

  it('invalidates the existing cache while a forced refresh is in flight', async () => {
    await getAv01Urls();
    let finishMetadata!: (text: string) => void;
    fetchPage.mockImplementationOnce(() => new Promise<string>(resolve => (finishMetadata = resolve)));
    accessToken = 'refreshed';
    const forced = getAv01Urls({ forceRefresh: true });
    const normal = getAv01Urls();
    expect(fetchPage).toHaveBeenCalledTimes(3);
    finishMetadata(JSON.stringify({ id: 1, title: 'Fresh video', storage_base: '/video/1', hls_layout: 1 }));
    const result = await forced;
    expect(result[0]).toMatchObject({ title: 'Fresh video' });
    expect(result[0].videoUrl).toContain('access_token=refreshed');
    expect(await normal).toEqual(result);
  });

  it('ignores a superseded lookup failure without replacing the current cache', async () => {
    let failOlder!: (error: Error) => void;
    fetchPage.mockImplementationOnce(() => new Promise<string>((_, reject) => (failOlder = reject)));
    const older = getAv01Urls();
    const current = await getAv01Urls({ forceRefresh: true });
    failOlder(new Error('old request failed'));
    expect(await older).toEqual([]);
    expect(await getAv01Urls()).toEqual(current);
  });

  it('reports an unreachable fallback and lets a later scan retry', async () => {
    const viaPage = fetchPage.getMockImplementation()!;
    const viaExtension = fetchExtension.getMockImplementation()!;
    fetchPage.mockImplementation(async (url, headers) =>
      url.includes('/manifest/') ? '<html />' : viaPage(url, headers),
    );
    fetchExtension.mockImplementation(async (url, headers) => {
      if (url.includes('gen-variant.m3u8')) throw new Error('fallback unavailable');
      return viaExtension(url, headers);
    });
    await expect(getAv01Urls()).rejects.toThrow('fallback unavailable');
    fetchPage.mockImplementation(viaPage);
    expect((await getAv01Urls())[0]).toMatchObject({ quality: '720p' });
  });

  it.each(['HTML response', 'failed request'])('retries after a %s from the playlist endpoint', async failure => {
    const playlistFetch = fetchPage.getMockImplementation()!;
    let failPlaylist = true;
    fetchPage.mockImplementation(async (url, headers) => {
      if (failPlaylist && url.includes('/manifest/')) {
        if (failure === 'failed request') throw new Error('temporary playlist failure');
        return '<!doctype html><title>Unavailable</title>';
      }
      return playlistFetch(url, headers);
    });

    if (failure === 'failed request') {
      await expect(getAv01Urls()).rejects.toThrow('temporary playlist failure');
    } else {
      expect(await getAv01Urls()).toEqual([]);
    }

    failPlaylist = false;
    expect((await getAv01Urls())[0]).toMatchObject({ quality: '720p' });
  });
});
