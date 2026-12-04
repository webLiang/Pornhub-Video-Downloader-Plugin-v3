import type { SiteVideoInfo } from '../types';
import { sanitizeFileName, waitForDomReady } from '../shared/dom';
import {
  HGDJ_PLAYBACK_TIMEOUT_MS,
  HGDJ_REQUEST_EVENT,
  HGDJ_RESPONSE_EVENT,
  readHgdjPlayerQuery,
  type HgdjPlaybackRequest,
  type HgdjPlaybackResult,
} from './bridge';

let playbackRequestSeq = 0;

/**
 * Read the current H5 player page.
 * The watch URL is `/pc/pages/player/player` or `/pages/player/player`, not the older `/video/{id}` site.
 */
export async function getHgdjUrls(): Promise<SiteVideoInfo[]> {
  await waitForDomReady();
  const query = readHgdjPlayerQuery(new URL(location.href));
  if (!query) return [];
  const pageUrl = location.href;
  const playback = await requestHgdjPlayback({
    requestId: `hgdj-${(playbackRequestSeq += 1)}`,
    pageUrl,
    ...query,
  });
  if (!playback?.videoUrl || playback.pageUrl !== pageUrl || location.href !== pageUrl) return [];
  const episode = playback.episode || query.episode;
  const title = sanitizeFileName(playback.title || `黄果短剧 ${query.dramaId}`);
  const info: SiteVideoInfo = {
    quality: 'default',
    videoUrl: playback.videoUrl,
    format: 'm3u8',
    title: `${title} 第${String(episode).padStart(2, '0')}集`,
  };
  if (playback.fallbackUrls && playback.fallbackUrls.length > 0) info.fallbackUrls = playback.fallbackUrls;
  return [info];
}

/** Ask the MAIN-world bridge and ignore a response that belongs to another sniff. */
function requestHgdjPlayback(request: HgdjPlaybackRequest): Promise<HgdjPlaybackResult | null> {
  return new Promise(resolve => {
    const timeout = setTimeout(() => finish(null), HGDJ_PLAYBACK_TIMEOUT_MS);
    /** Stop listening after the matching response or the deadline. */
    function finish(result: HgdjPlaybackResult | null): void {
      clearTimeout(timeout);
      document.removeEventListener(HGDJ_RESPONSE_EVENT, receive);
      resolve(result);
    }
    /** Accept only the JSON payload for this request id. */
    function receive(event: Event): void {
      try {
        const result = JSON.parse((event as CustomEvent<string>).detail) as HgdjPlaybackResult;
        if (result?.requestId !== request.requestId) return;
        finish(result);
      } catch (error) {
        console.warn('[hgdj] playback response parse failed', error);
        finish(null);
      }
    }
    document.addEventListener(HGDJ_RESPONSE_EVENT, receive);
    document.dispatchEvent(new CustomEvent(HGDJ_REQUEST_EVENT, { detail: JSON.stringify(request) }));
  });
}
