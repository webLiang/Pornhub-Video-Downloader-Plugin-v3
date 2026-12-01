import { describe, expect, it } from 'vitest';
import {
  buildSurritQualityUrls,
  extractPackedQualityLabels,
  extractPackedSurritMediaUrls,
  extractSurritPlaylistFromPackedHtml,
  uuidFromPackedHexParts,
  uuidFromSurritPlaylistUrl,
} from './extractPacked';

/** Live packed fragment captured from https://missav.live/mive-001 */
const LIVE_PACKED =
  'm3u8|2bed68c3749a|81e6|4a6a|e051|5163478c|com|surrit|https|video|1080p|source1280|720p|source842|playlist|source';

/**
 * Packer call from a recent watch page. The blank dictionary slot is the subdomain `c`,
 * so the player loads https://c.surrit.com rather than the apex host.
 */
const RECENT_PACKER =
  "eval(function(p,a,c,k,e,d){e=function(c){return c.toString(36)};if(!''.replace(/^/,String)){while(c--){d[c.toString(a)]=k[c]||c.toString(a)}k=[function(e){return d[e]}];e=function(){return'\\\\w+'};c=1};while(c--){if(k[c]){p=p.replace(new RegExp('\\\\b'+e(c)+'\\\\b','g'),k[c])}}return p}('f=\\'8://c.7.6/5-4-3-2-1/e.0\\';d=\\'8://c.7.6/5-4-3-2-1/a/9.0\\';b=\\'8://c.7.6/5-4-3-2-1/a/9.0\\';',16,16,'m3u8|e8f3821470cd|bfe2|4e48|2edd|88b8470a|com|surrit|https|video|720p|source1280||source842|playlist|source'.split('|'),0,{}))";

describe('missav packed HLS extraction', () => {
  it('reverses packed hex fragments into a UUID', () => {
    expect(uuidFromPackedHexParts('2bed68c3749a|81e6|4a6a|e051|5163478c')).toBe('5163478c-e051-4a6a-81e6-2bed68c3749a');
  });

  it('builds surrit master playlist from packed HTML', () => {
    const html = `<script>eval(function(p,a,c,k,e,d){})('${LIVE_PACKED}')</script>`;
    expect(extractSurritPlaylistFromPackedHtml(html)).toBe(
      'https://surrit.com/5163478c-e051-4a6a-81e6-2bed68c3749a/playlist.m3u8',
    );
  });

  it('prefers an explicit surrit playlist URL when present', () => {
    const html =
      'ignore packed ' + LIVE_PACKED + ' and use https://surrit.com/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/playlist.m3u8';
    expect(extractSurritPlaylistFromPackedHtml(html)).toBe(
      'https://surrit.com/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/playlist.m3u8',
    );
  });

  it('returns null when the page has no player payload', () => {
    expect(extractSurritPlaylistFromPackedHtml('<html>no player</html>')).toBeNull();
  });

  it('reads quality labels from the packed source list', () => {
    expect(extractPackedQualityLabels(LIVE_PACKED)).toEqual(['1080p', '720p']);
  });

  it('builds media playlist URLs from uuid + qualities', () => {
    expect(buildSurritQualityUrls('5163478c-e051-4a6a-81e6-2bed68c3749a', ['1080p', '720p'])).toEqual([
      'https://surrit.com/5163478c-e051-4a6a-81e6-2bed68c3749a/1080p/video.m3u8',
      'https://surrit.com/5163478c-e051-4a6a-81e6-2bed68c3749a/720p/video.m3u8',
    ]);
  });

  it('parses uuid from a surrit playlist URL', () => {
    expect(uuidFromSurritPlaylistUrl('https://surrit.com/5163478c-e051-4a6a-81e6-2bed68c3749a/playlist.m3u8')).toBe(
      '5163478c-e051-4a6a-81e6-2bed68c3749a',
    );
    expect(uuidFromSurritPlaylistUrl('https://c.surrit.com/88b8470a-2edd-4e48-bfe2-e8f3821470cd/playlist.m3u8')).toBe(
      '88b8470a-2edd-4e48-bfe2-e8f3821470cd',
    );
  });

  it('reads the subdomain playlist from a recent packer call', () => {
    expect(extractSurritPlaylistFromPackedHtml(RECENT_PACKER)).toBe(
      'https://c.surrit.com/88b8470a-2edd-4e48-bfe2-e8f3821470cd/playlist.m3u8',
    );
    expect(extractPackedSurritMediaUrls(RECENT_PACKER)).toEqual([
      {
        quality: '720p',
        url: 'https://c.surrit.com/88b8470a-2edd-4e48-bfe2-e8f3821470cd/720p/video.m3u8',
      },
    ]);
  });

  it('keeps reconstructed quality URLs on the playlist subdomain', () => {
    expect(buildSurritQualityUrls('88b8470a-2edd-4e48-bfe2-e8f3821470cd', ['720p'], 'https://c.surrit.com')).toEqual([
      'https://c.surrit.com/88b8470a-2edd-4e48-bfe2-e8f3821470cd/720p/video.m3u8',
    ]);
  });
});
