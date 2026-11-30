import { describe, expect, it, vi } from 'vitest';
import { siteHostGetUrls } from '../index';
import {
  buildNjavVideoListUrl,
  extractM3u8Urls,
  extractNjavJmPath,
  isNjavWatchPath,
  parseNjavPlayerPaths,
  parseNjavVideoId,
  parseUpload18PlaylistUrl,
  upload18PlayUrlFromPlayerPath,
} from './extractWatch';
import { getNjavUrls } from './getUrls';
import { resolveNjavVideos } from './resolveVideos';

const PAGE = `<div id="page-video" v-scope="Video({id: '19758'})"></div><h1>Example title</h1>`;

describe('njav watch parsing', () => {
  it('matches watch paths only', () => {
    expect(isNjavWatchPath('/zh/xvideos/ssis-501')).toBe(true);
    expect(isNjavWatchPath('/en/xvideos/ssis-501/')).toBe(true);
    expect(isNjavWatchPath('/zh/recent-update/')).toBe(false);
  });

  it('reads the Vue id, player paths, and /jm token', () => {
    expect(parseNjavVideoId(PAGE)).toBe('19758');
    expect(parseNjavVideoId('let id = "19758";')).toBe('19758');
    expect(parseNjavPlayerPaths(JSON.stringify({ status: 200, data: [{ url: '/vv/ssis-501' }] }))).toEqual([
      '/vv/ssis-501',
    ]);
    expect(extractNjavJmPath('videoFrame.src = "/jm/AbCd+12/==";')).toBe('/jm/AbCd+12/==');
    expect(extractM3u8Urls('src="https:\\/\\/cdn.example\\/a.m3u8?x=1\\u0026y=2"')).toEqual([
      'https://cdn.example/a.m3u8?x=1&y=2',
    ]);
    expect(upload18PlayUrlFromPlayerPath('/vv/mizd-547-uncensored-leak?poster=1')).toBe(
      'https://upload18.to/play/index/mizd-547-uncensored-leak',
    );
    expect(
      parseUpload18PlaylistUrl(
        '<script>window.PLAYER_CONFIG = {"m3u8":"https:\\/\\/helvid.com\\/m\\/abc?e=1\\u0026h=2"};</script>',
      ),
    ).toBe('https://helvid.com/m/abc?e=1&h=2');
    expect(new URL(buildNjavVideoListUrl('https://www.njav.com', '530193')).searchParams.get('r')).toBeTruthy();
  });

  it('is registered on njav.com', () => {
    expect(siteHostGetUrls['njav.com']?.getUrls).toBe(getNjavUrls);
  });
});

describe('njav playlist resolution', () => {
  it('continues to the next player when the list contains malformed candidates', async () => {
    const playlist = 'https://cdn.example/master.m3u8';
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes('/api/v/')) {
        return JSON.stringify({ data: [{ url: 'https://[' }, { url: '/vv/%broken' }, { url: '/embed/available' }] });
      }
      if (url.endsWith('/embed/available')) return `<video src="${playlist}"></video>`;
      if (url === playlist) return '#EXTM3U\n';
      throw new Error(url);
    });

    const items = await resolveNjavVideos({
      pageHtml: PAGE,
      pageUrl: 'https://www.njav.com/zh/xvideos/sample',
      title: 'Example title',
      onPlayerCode: vi.fn(),
      fetchText,
      fetchHop: vi.fn(),
    });

    expect(items).toMatchObject([{ videoUrl: playlist, format: 'm3u8' }]);
  });

  it('uses the embedded player when the watch page has no numeric video id', async () => {
    const playlist = 'https://cdn.example/master.m3u8';
    const fetchText = vi.fn(async (url: string) => {
      if (url.endsWith('/embed/available')) return `<video src="${playlist}"></video>`;
      if (url === playlist) return '#EXTM3U\n';
      throw new Error(url);
    });

    const items = await resolveNjavVideos({
      pageHtml: '<div id="player"><iframe src="/embed/available"></iframe></div>',
      pageUrl: 'https://www.njav.com/zh/xvideos/sample',
      title: 'Example title',
      frameSrc: '/embed/available',
      fetchText,
      fetchHop: vi.fn(),
    });

    expect(items).toMatchObject([{ videoUrl: playlist, format: 'm3u8' }]);
    expect(fetchText.mock.calls.map(([url]) => url)).toEqual(['https://www.njav.com/embed/available', playlist]);
  });

  it('follows /api/v then the /vv page m3u8', async () => {
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes('/api/v/19758/videos?r=')) {
        return JSON.stringify({ data: [{ url: '/vv/ssis-501' }] });
      }
      if (url.endsWith('/vv/ssis-501')) {
        return '<script>source="https://cdn.example/playlist.m3u8"</script>';
      }
      if (url === 'https://cdn.example/playlist.m3u8') {
        return '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1280x720\n720/video.m3u8\n';
      }
      throw new Error(url);
    });
    const items = await resolveNjavVideos({
      pageHtml: PAGE,
      pageUrl: 'https://www.njav.com/zh/xvideos/ssis-501',
      title: 'Example title',
      fetchText,
      fetchHop: async () => {
        throw new Error('hop not used');
      },
    });
    expect(items[0]).toMatchObject({
      quality: '720p',
      videoUrl: 'https://cdn.example/720/video.m3u8',
      headers: { Origin: 'https://www.njav.com', Referer: 'https://www.njav.com/' },
    });
  });

  it('follows the /jm hop when the /vv page only has a player token', async () => {
    const fetchHop = vi.fn(async () => ({
      text: 'https://files.example/master.m3u8',
      url: 'https://upload18.to/e/file',
    }));
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes('/api/v/')) return JSON.stringify({ data: [{ url: '/vv/ssis-501' }] });
      if (url.includes('/vv/')) return 'videoFrame.src = "/jm/AbCd";';
      if (url === 'https://files.example/master.m3u8') return '#EXTM3U\n';
      throw new Error(url);
    });
    const items = await resolveNjavVideos({
      pageHtml: PAGE,
      pageUrl: 'https://www.njav.com/zh/xvideos/ssis-501',
      title: 'Example title',
      fetchText,
      fetchHop,
    });
    expect(fetchHop).toHaveBeenCalledWith('https://www.njav.com/jm/AbCd', {
      Origin: 'https://www.njav.com',
      Referer: 'https://www.njav.com/',
    });
    expect(items[0].videoUrl).toBe('https://files.example/master.m3u8');
    expect(items[0].headers).toEqual({ Origin: 'https://upload18.to', Referer: 'https://upload18.to/' });
  });

  it('reads the signed playlist from upload18 PLAYER_CONFIG when the URL has no .m3u8 suffix', async () => {
    const playlist = 'https://helvid.com/m/abc?e=1&h=2';
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes('/api/v/')) return JSON.stringify({ data: [{ url: '/vv/mizd-547-uncensored-leak' }] });
      if (url.includes('/vv/')) return '<div id="video-frame"></div>';
      if (url.startsWith('https://upload18.to/play/index/')) {
        return `<script>window.PLAYER_CONFIG = ${JSON.stringify({ m3u8: playlist })};</script>`;
      }
      if (url === playlist) {
        return '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1280x720\n720/index.m3u8\n';
      }
      throw new Error(url);
    });
    const items = await resolveNjavVideos({
      pageHtml: 'let id = "530193";',
      pageUrl: 'https://www.njav.com/en/xvideos/dldss-561-uncensored-leak',
      title: 'Example title',
      fetchText,
      fetchHop: async () => {
        throw new Error('hop not used');
      },
    });
    expect(items[0]).toMatchObject({
      quality: '720p',
      videoUrl: 'https://helvid.com/m/720/index.m3u8',
      headers: { Origin: 'https://upload18.to', Referer: 'https://upload18.to/' },
    });
  });
});
