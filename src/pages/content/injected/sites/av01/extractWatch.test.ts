import { describe, expect, it, vi } from 'vitest';
import { siteHostGetUrls } from '../index';
import { getAv01Urls } from './getUrls';
import {
  appendAccessToken,
  buildAv01CdnAccessUrl,
  buildAv01DownloadUrl,
  buildAv01Hb,
  buildAv01MasterUrl,
  parseAv01AccessToken,
  parseAv01Geo,
  parseAv01VideoId,
  parseAv01VideoMeta,
  retargetOrigin,
} from './extractWatch';
import { resolveAv01Videos } from './resolveVideos';

const STORAGE = '/20261126a/mida00912';

describe('av01 watch parsing', () => {
  it('reads the video id from a language watch path', () => {
    expect(parseAv01VideoId('/jp/video/227049/mida-912')).toBe('227049');
    expect(parseAv01VideoId('/en/video/227049')).toBe('227049');
    expect(parseAv01VideoId('/jp/')).toBeNull();
  });

  it('builds the player hb hash', async () => {
    expect(await buildAv01Hb(STORAGE, 1)).toBe('d3548897c34619d8');
  });

  it('parses video metadata and geo tokens', () => {
    expect(
      parseAv01VideoMeta(
        JSON.stringify({
          id: 227049,
          dvd_id: 'MIDA-912',
          title: 'Example',
          storage_base: STORAGE,
          hls_layout: 1,
        }),
      ),
    ).toMatchObject({ id: '227049', storageBase: STORAGE, hlsLayout: 1 });
    expect(parseAv01VideoMeta('{"id":1}')).toBeNull();
    expect(parseAv01Geo(JSON.stringify({ token_v2: 't', expires: '9', ip: '203.0.113.8' }))).toMatchObject({
      token_v2: 't',
      ip: '203.0.113.8',
    });
    expect(parseAv01AccessToken('{"access_token":"tok"}')).toBe('tok');
  });

  it('builds cdn-access and master URLs', () => {
    expect(buildAv01CdnAccessUrl('227049', { token_v2: 't', expires: '9', ip: '203.0.113.8', comp: true })).toBe(
      'https://customers.iw01.xyz/api/v1/videos/227049/cdn-access?token_v2=t&expires=9&ip=203.0.113.8&comp=true',
    );
    expect(buildAv01MasterUrl('https://www.av01.media', '227049', 'abc')).toBe(
      'https://www.av01.media/api/v1/videos/227049/manifest/master.m3u8?hb=abc',
    );
    expect(appendAccessToken('https://cdn.example/a.m3u8?hb=abc', 'tok')).toBe(
      'https://cdn.example/a.m3u8?hb=abc&access_token=tok',
    );
    expect(
      retargetOrigin('https://www.av01.media/api/v1/videos/1/manifest/a.m3u8?hb=abc', 'https://customers.iw01.xyz'),
    ).toBe('https://customers.iw01.xyz/api/v1/videos/1/manifest/a.m3u8?hb=abc');
  });

  it('is registered on av01.media', () => {
    expect(siteHostGetUrls['av01.media']?.getUrls).toBe(getAv01Urls);
  });

  it.each(['https://av01.media', 'https://www.av01.media', 'https://jp.av01.media'])(
    'routes owned manifest URLs from %s to the CDN without losing signing parameters',
    origin => {
      expect(buildAv01DownloadUrl(`${origin}/api/v1/videos/227485/manifest/360.m3u8?hb=abc`, 'tok')).toBe(
        'https://customers.iw01.xyz/api/v1/videos/227485/manifest/360.m3u8?hb=abc&access_token=tok',
      );
    },
  );

  it.each([
    'https://customers.iw01.xyz/api/v1/videos/227485/manifest/360.m3u8',
    'https://cdn.example/api/v1/videos/227485/manifest/360.m3u8',
    'https://av01.media.example/api/v1/videos/227485/manifest/360.m3u8',
    'https://notav01.media/api/v1/videos/227485/manifest/360.m3u8',
    'http://www.av01.media/api/v1/videos/227485/manifest/360.m3u8',
    'https://user:password@www.av01.media/api/v1/videos/227485/manifest/360.m3u8',
    'https://www.av01.media/unrelated/360.m3u8',
    'https://www.av01.media/api/v1/videos/227485/manifest/segment.m4s',
  ])('keeps URLs outside the owned HTTPS manifest route unchanged: %s', url => {
    expect(buildAv01DownloadUrl(`${url}?hb=abc`, 'tok')).toBe(`${url}?hb=abc&access_token=tok`);
  });

  it('preserves an existing variant access token when changing its host', () => {
    expect(
      buildAv01DownloadUrl(
        'https://www.av01.media/api/v1/videos/227485/manifest/360.m3u8?hb=abc&access_token=variant-token',
        'master-token',
      ),
    ).toBe('https://customers.iw01.xyz/api/v1/videos/227485/manifest/360.m3u8?hb=abc&access_token=variant-token');
  });
});

describe('av01 playlist resolution', () => {
  const video = {
    id: 227049,
    dvd_id: 'MIDA-912',
    title: 'Example',
    storage_base: STORAGE,
    hls_layout: 1,
  };
  const geo = { token_v2: 't', expires: '9', ip: '203.0.113.8', comp: false, dynamic_playlist: false };
  const master =
    '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3127950,RESOLUTION=1920x1080\nindex90-sv3-v1-a1.m3u8?hb=d3548897c34619d8\n';

  it('fetches independent API pairs concurrently and leaves the public master unsigned', async () => {
    const deferred = () => {
      let resolve!: (text: string) => void;
      const promise = new Promise<string>(complete => (resolve = complete));
      return { promise, resolve };
    };
    const metadataResponse = deferred();
    const geoResponse = deferred();
    const accessResponse = deferred();
    const masterResponse = deferred();
    const fetchText = vi.fn((url: string) => {
      if (url.includes('geo.js')) return geoResponse.promise;
      if (url.includes('cdn-access')) return accessResponse.promise;
      if (url.includes('master.m3u8')) return masterResponse.promise;
      return metadataResponse.promise;
    });
    const pending = resolveAv01Videos({
      origin: 'https://www.av01.media',
      pathname: '/jp/video/227049/mida-912',
      fetchText,
    });
    expect(fetchText.mock.calls.map(([url]) => url)).toEqual([
      'https://www.av01.media/api/v1/videos/227049',
      'https://files.iw01.xyz/edge/geo.js?json',
    ]);

    metadataResponse.resolve(JSON.stringify(video));
    await Promise.resolve();
    expect(fetchText).toHaveBeenCalledTimes(2);
    geoResponse.resolve(JSON.stringify(geo));
    await vi.waitFor(() => expect(fetchText).toHaveBeenCalledTimes(4));
    const urls = fetchText.mock.calls.slice(2).map(([url]) => url);
    expect(urls).toEqual(
      expect.arrayContaining([
        expect.stringContaining('/cdn-access?'),
        'https://www.av01.media/api/v1/videos/227049/manifest/master.m3u8?hb=d3548897c34619d8',
      ]),
    );

    accessResponse.resolve(JSON.stringify({ access_token: 'tok' }));
    masterResponse.resolve(master);
    expect((await pending)[0].videoUrl).toBe(
      'https://customers.iw01.xyz/api/v1/videos/227049/manifest/index90-sv3-v1-a1.m3u8?hb=d3548897c34619d8&access_token=tok',
    );
  });

  it('appends access_token onto each variant so segment playlists are signed', async () => {
    const fetchText = async (url: string) => {
      if (url.includes('/api/v1/videos/227049') && !url.includes('manifest') && !url.includes('cdn-access')) {
        return JSON.stringify(video);
      }
      if (url.includes('geo.js')) return JSON.stringify(geo);
      if (url.includes('cdn-access')) return JSON.stringify({ access_token: 'tok' });
      if (url.includes('master.m3u8')) return master;
      throw new Error(url);
    };

    const items = await resolveAv01Videos({
      origin: 'https://www.av01.media',
      pathname: '/jp/video/227049/mida-912',
      fetchText,
    });
    expect(items).toEqual([
      {
        quality: '1080p',
        videoUrl:
          'https://customers.iw01.xyz/api/v1/videos/227049/manifest/index90-sv3-v1-a1.m3u8?hb=d3548897c34619d8&access_token=tok',
        format: 'm3u8',
        title: 'MIDA912 Example',
        headers: { Origin: 'https://www.av01.media', Referer: 'https://www.av01.media/' },
      },
    ]);
  });

  it.each([true, false, undefined])('uses the CDN for downloads when dynamic_playlist is %s', async dynamicPlaylist => {
    const fetchText = async (url: string) => {
      if (url.includes('geo.js')) return JSON.stringify({ ...geo, dynamic_playlist: dynamicPlaylist });
      if (url.includes('cdn-access')) return JSON.stringify({ access_token: 'tok' });
      if (url.includes('/api/v1/videos/227049') && !url.includes('manifest')) return JSON.stringify(video);
      if (url.includes('master.m3u8')) return master;
      throw new Error(url);
    };
    const [item] = await resolveAv01Videos({
      origin: 'https://www.av01.media',
      pathname: '/jp/video/227049/mida-912',
      fetchText,
    });
    expect(item.videoUrl).toBe(
      'https://customers.iw01.xyz/api/v1/videos/227049/manifest/index90-sv3-v1-a1.m3u8?hb=d3548897c34619d8&access_token=tok',
    );
  });

  it('keeps external variants on their original hosts and routes AV01 fallback playlists through the CDN', async () => {
    const fetchText = async (url: string) => {
      if (url.includes('geo.js')) return JSON.stringify({ ...geo, dynamic_playlist: true });
      if (url.includes('cdn-access')) return JSON.stringify({ access_token: 'tok' });
      if (url.includes('/api/v1/videos/227049') && !url.includes('manifest')) return JSON.stringify(video);
      if (url.includes('master.m3u8')) {
        return (
          master +
          '#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360\nhttps://cdn.example/video/360.m3u8?hb=external\n'
        );
      }
      throw new Error(url);
    };
    const items = await resolveAv01Videos({
      origin: 'https://www.av01.media',
      pathname: '/jp/video/227049/mida-912',
      fetchText,
    });
    const cdnUrl =
      'https://customers.iw01.xyz/api/v1/videos/227049/manifest/index90-sv3-v1-a1.m3u8?hb=d3548897c34619d8&access_token=tok';
    const externalUrl = 'https://cdn.example/video/360.m3u8?hb=external&access_token=tok';
    expect(items).toMatchObject([
      { videoUrl: cdnUrl, fallbackUrls: [externalUrl] },
      { videoUrl: externalUrl, fallbackUrls: [cdnUrl] },
    ]);
  });

  it('returns nothing off a watch route', async () => {
    const fetchText = async () => {
      throw new Error('should not fetch');
    };
    expect(await resolveAv01Videos({ origin: 'https://www.av01.media', pathname: '/jp/', fetchText })).toEqual([]);
  });
});
