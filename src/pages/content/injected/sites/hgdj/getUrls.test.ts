import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { siteHostGetUrls } from '../index';
import { readHgdjPlayMedia, readHgdjPlayerQuery, readHgdjStoredValue } from './bridge';
import domains from './domains.json';
import { getHgdjUrls } from './getUrls';
import { installHgdjBridge } from './pageBridge';

const deviceId = 'a'.repeat(32);
const token = 'session-token';
const fallback = '/api/v1/episodes/2578/media/index.m3u8?ticket=fallback';
const direct = 'https://cdn.example/direct.m3u8?ticket=direct';
const fetchMock = vi.fn();

/** Episode play JSON. The fallback playlist is the one whose keys can be fetched. */
function playBody(locked = false) {
  return {
    id: 2578,
    locked,
    title: '第1集',
    media_routes: [{ key_fallback_url: fallback, url: direct, route_id: 'origin' }],
    video_url: '',
  };
}

describe('Huangguo H5 player sniffing', () => {
  beforeAll(() => installHgdjBridge());

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    localStorage.clear();
    history.replaceState(null, '', '/pc/pages/player/player?id=608&episode=1&episodeId=2578');
    localStorage.setItem('duanju_token', JSON.stringify({ type: 'string', data: token }));
    localStorage.setItem('duanju_device_id', deviceId);
  });

  it('registers the live H5 fronts and not download landing pages', () => {
    expect(domains).toEqual(['hgdjh64.lol', 'hgdjh65.lol']);
    for (const domain of domains) {
      expect(siteHostGetUrls[domain]?.getUrls).toBe(getHgdjUrls);
    }
    expect(siteHostGetUrls['dj687.com']).toBeUndefined();
    expect(siteHostGetUrls['hgdj90.com']).toBeUndefined();
    const manifest = readFileSync('manifest.js', 'utf8');
    expect(manifest).toContain('registrableHostMatches(hgdjDomains)');
  });

  it('reads the PC and mobile player query', () => {
    expect(
      readHgdjPlayerQuery(new URL('https://120314.hgdjh65.lol/pc/pages/player/player?id=608&episode=1&episodeId=2578')),
    ).toEqual({
      dramaId: '608',
      episodeId: '2578',
      episode: 1,
      client: 'pc',
    });
    expect(
      readHgdjPlayerQuery(new URL('https://1.hgdjh64.lol/pages/player/player?id=608&episodeId=2578')),
    ).toMatchObject({
      client: 'h5',
      episode: 1,
    });
    expect(readHgdjPlayerQuery(new URL('https://dj687.com/'))).toBeNull();
  });

  it('unwraps the stored token and prefers the key-fallback playlist', () => {
    expect(readHgdjStoredValue(JSON.stringify({ type: 'string', data: token }))).toBe(token);
    expect(readHgdjStoredValue(token)).toBe(token);
    expect(readHgdjPlayMedia(playBody(), '2578', 'https://120314.hgdjh65.lol')).toEqual({
      videoUrl: `https://120314.hgdjh65.lol${fallback}`,
    });
    expect(readHgdjPlayMedia(playBody(true), '2578', 'https://120314.hgdjh65.lol')).toBeNull();
    expect(
      readHgdjPlayMedia(
        { code: 0, data: { id: '2579', locked: false, video_url: direct } },
        '2578',
        'https://120314.hgdjh65.lol',
      ),
    ).toBeNull();
  });

  it('asks the page session for the PC playlist and drama title', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes('/play?')) return { ok: true, json: async () => playBody() };
      return { ok: true, json: async () => ({ title: 'Example series' }) };
    });
    expect(await getHgdjUrls()).toEqual([
      {
        quality: 'default',
        videoUrl: `${location.origin}${fallback}`,
        format: 'm3u8',
        title: 'Example series 第01集',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${location.origin}/api/v1/episodes/2578/play?playback_client=pc`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Bearer ${token}`,
          'X-Device-Id': deviceId,
          'X-Client-Surface': 'desktop-pc',
        }),
      }),
    );
  });

  it('uses the mobile play client on the phone player path', async () => {
    history.replaceState(null, '', '/pages/player/player?id=608&episode=2&episodeId=2579');
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes('/play?')) {
        return { ok: true, json: async () => ({ id: 2579, locked: false, video_url: direct }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    expect((await getHgdjUrls())[0]).toMatchObject({ videoUrl: direct, title: '黄果短剧 608 第02集' });
    expect(fetchMock).toHaveBeenCalledWith(
      `${location.origin}/api/v1/episodes/2579/play?playback_client=h5`,
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Client-Surface': 'mobile-h5' }),
      }),
    );
  });

  it('returns nothing without a session, off the player, or when playback is locked', async () => {
    localStorage.clear();
    expect(await getHgdjUrls()).toEqual([]);
    localStorage.setItem('duanju_token', token);
    localStorage.setItem('duanju_device_id', deviceId);
    history.replaceState(null, '', '/pc/pages/main/main');
    expect(await getHgdjUrls()).toEqual([]);
    history.replaceState(null, '', '/pc/pages/player/player?id=608&episode=1&episodeId=2578');
    fetchMock.mockResolvedValue({ ok: true, json: async () => playBody(true) });
    expect(await getHgdjUrls()).toEqual([]);
  });
});
