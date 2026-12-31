import type { SiteVideoInfo } from '../types';
import { waitForDomReady, sanitizeFileName } from '../shared/dom';
import {
  HUANGGUO_PLAYBACK_TIMEOUT_MS,
  HUANGGUO_REQUEST_EVENT,
  HUANGGUO_RESPONSE_EVENT,
  HUANGGUO_WATCH_PATH,
  isHuangguoEpisode,
  isHuangguoMediaId,
  normalizeHuangguoMediaUrl,
  sanitizeHuangguoHeaders,
  type HuangguoPlaybackRequest,
  type HuangguoPlaybackResult,
} from './bridge';

interface HuangguoInitialData {
  id?: string | number;
  title?: string;
  ep?: number;
  trackingEpisodes?: Record<string, { episode: number }>;
}

export interface HuangguoSeries {
  id: string;
  title: string;
  episodes: number[];
  currentEpisode: number;
}

let playbackRequestSeq = 0;

/** Read the current episode rather than caching the initial SSR episode after navigation. */
export function getHuangguoEpisode(url: URL, initial: HuangguoInitialData, doc: Document): number {
  const active = doc.querySelector('.hg-web-play__ep.is-active[data-ep-id], .hg-play__ep-item.is-active[data-ep-id]');
  const episode = Number(
    active?.getAttribute('data-ep-id') ||
      url.pathname.match(/\/ep-(\d+)\/?$/)?.[1] ||
      url.searchParams.get('ep') ||
      initial.ep ||
      1,
  );
  return isHuangguoEpisode(episode) ? episode : 1;
}

/** Share the watch-page identity and filename between single and series downloads. */
function readWatchPage() {
  const id = location.pathname.match(HUANGGUO_WATCH_PATH)?.[1];
  if (!id || !isHuangguoMediaId(id, 19)) return null;
  let initial: HuangguoInitialData;
  try {
    initial = JSON.parse(document.getElementById('videoInitialData')?.textContent || '{}');
    if (!initial || typeof initial !== 'object' || Array.isArray(initial)) return null;
  } catch (error) {
    console.warn('[huangguo] initial data parse failed', error);
    return null;
  }
  const rawTitle =
    typeof initial.title === 'string' && initial.title ? initial.title : document.querySelector('h1')?.textContent;
  const title = sanitizeFileName(rawTitle || '') || `黄果短剧 ${id}`;
  return { id, title, initial };
}

/** Read only published episode numbers. Never expand a total count or prefetch signed playlists. */
export function getHuangguoSeries(): HuangguoSeries | null {
  const page = readWatchPage();
  if (!page) return null;
  const { id, title, initial } = page;
  if (initial.id != null && String(initial.id) !== id) return null;

  const numbers = new Set<number>();
  function addEpisode(value: string): void {
    if (isHuangguoMediaId(value, 10) && Number(value) <= 2147483647) numbers.add(Number(value));
  }
  const tracks = initial.trackingEpisodes;
  if (tracks && typeof tracks === 'object' && !Array.isArray(tracks)) {
    for (const [key, track] of Object.entries(tracks)) {
      if (track?.episode === Number(key)) addEpisode(key);
    }
  }
  for (const item of document.querySelectorAll<HTMLElement>(
    '.hg-web-play__ep[data-ep-id], .hg-play__ep-item[data-ep-id]',
  )) {
    if (item instanceof HTMLAnchorElement && item.href && item.pathname.match(HUANGGUO_WATCH_PATH)?.[1] !== id)
      continue;
    addEpisode(item.dataset.epId);
  }
  const currentEpisode = getHuangguoEpisode(new URL(location.href), initial, document);
  if (numbers.size < 2 || !numbers.has(currentEpisode)) return null;
  return { id, title, currentEpisode, episodes: [...numbers].sort((a, b) => a - b) };
}

/**
 * Refresh the signed playlist through the page's encrypted playback API.
 * SSR `videoSrc` is empty on current watch pages and is not a fallback.
 */
export async function getHuangguoUrls(): Promise<SiteVideoInfo[]> {
  await waitForDomReady();
  const page = readWatchPage();
  if (!page) return [];
  const { id, title, initial } = page;
  const pageUrl = location.href;
  const episode = getHuangguoEpisode(new URL(pageUrl), initial, document);
  const playback = await requestHuangguoPlayback({
    requestId: `hg-${(playbackRequestSeq += 1)}`,
    pageUrl,
    id,
    episode,
  });
  const videoUrl = normalizeHuangguoMediaUrl(playback?.videoUrl);
  if (
    !videoUrl ||
    playback?.pageUrl !== pageUrl ||
    location.href !== pageUrl ||
    getHuangguoEpisode(new URL(pageUrl), initial, document) !== episode
  ) {
    return [];
  }
  const headers = sanitizeHuangguoHeaders(playback?.headers);
  const info: SiteVideoInfo = {
    quality: 'default',
    videoUrl,
    format: /\.mp4(?:$|[?#])/i.test(videoUrl) ? 'mp4' : 'm3u8',
    title: `${title} 第${String(episode).padStart(2, '0')}集`,
  };
  if (headers) info.headers = headers;
  return [info];
}

/** Ask the MAIN-world bridge and ignore responses that belong to another sniff. */
function requestHuangguoPlayback(request: HuangguoPlaybackRequest): Promise<HuangguoPlaybackResult | null> {
  return new Promise(resolve => {
    const timeout = setTimeout(() => finish(null), HUANGGUO_PLAYBACK_TIMEOUT_MS);
    /** Stop listening after the matching response or the deadline. */
    function finish(result: HuangguoPlaybackResult | null): void {
      clearTimeout(timeout);
      document.removeEventListener(HUANGGUO_RESPONSE_EVENT, receive);
      resolve(result);
    }
    /** Accept only the JSON payload for this request id. */
    function receive(event: Event): void {
      try {
        const result = JSON.parse((event as CustomEvent<string>).detail) as HuangguoPlaybackResult;
        if (result?.requestId !== request.requestId) return;
        finish(result);
      } catch (error) {
        console.warn('[huangguo] playback response parse failed', error);
        finish(null);
      }
    }
    document.addEventListener(HUANGGUO_RESPONSE_EVENT, receive);
    document.dispatchEvent(new CustomEvent(HUANGGUO_REQUEST_EVENT, { detail: JSON.stringify(request) }));
  });
}
