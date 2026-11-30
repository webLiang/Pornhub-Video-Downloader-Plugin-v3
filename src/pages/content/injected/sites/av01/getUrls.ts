import type { SiteVideoInfo } from '../types';
import { fetchTextPreferPage, fetchTextViaExtension } from '../shared/extFetch';
import { resolveAv01Videos } from './resolveVideos';
import { parseAv01VideoId } from './extractWatch';

const SIGNATURE_MARGIN_MS = 15_000;
const LOOKUP_TIMEOUT_MS = 8_000;
let lookupGeneration = 0;
let pendingSniff: { key: string; generation: number; result: Promise<SiteVideoInfo[]> } | undefined;
let cachedSniff: { key: string; expiresAt: number; videos: SiteVideoInfo[] } | undefined;

/** Keep results for this page's lifetime, bounded only by actual signature expiry. */
function cacheExpiresAt(videos: SiteVideoInfo[]): number {
  let expiresAt = Number.POSITIVE_INFINITY;
  for (const video of videos) {
    for (const url of [video.videoUrl, ...(video.fallbackUrls || [])]) {
      try {
        const token = new URL(url).searchParams.get('access_token');
        const payload = token?.split('.')[1];
        if (!payload) continue;
        const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const { exp } = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
        if (typeof exp === 'number' && Number.isFinite(exp)) {
          expiresAt = Math.min(expiresAt, exp * 1000 - SIGNATURE_MARGIN_MS);
        }
      } catch {
        // Without a readable expiry, keep the result until navigation or manual refresh.
      }
    }
  }
  return expiresAt;
}

/** Same-origin calls retain the page's cookies; cross-origin APIs use the worker. */
async function fetchAv01Text(url: string): Promise<string> {
  const host = new URL(url).hostname;
  const options = { timeoutMs: LOOKUP_TIMEOUT_MS };
  if (host === location.hostname || host === 'av01.media' || host.endsWith('.av01.media')) {
    return fetchTextPreferPage(url, undefined, options);
  }
  return fetchTextViaExtension(url, { Origin: location.origin, Referer: `${location.origin}/` }, options);
}

/** Reopening the popup reuses page-local results; explicit refresh replaces them. */
export async function getAv01Urls(options?: { forceRefresh?: boolean }): Promise<SiteVideoInfo[]> {
  const { origin, pathname } = location;
  const key = `${origin}${pathname}`;
  if (!parseAv01VideoId(pathname)) {
    cachedSniff = undefined;
    pendingSniff = undefined;
    lookupGeneration++;
    return [];
  }

  if (cachedSniff?.key !== key || options?.forceRefresh) cachedSniff = undefined;
  if (cachedSniff && cachedSniff.expiresAt > Date.now()) return cachedSniff.videos;

  if (pendingSniff?.key !== key || options?.forceRefresh) {
    cachedSniff = undefined;
    const generation = ++lookupGeneration;
    const result = resolveAv01Videos({ origin, pathname, fetchText: fetchAv01Text });
    pendingSniff = { key, generation, result };
    // Each generation alone can populate the cache. A late result from a
    // previous video or manual refresh cannot replace the current lookup.
    void result
      .then(videos => {
        if (generation !== lookupGeneration || `${location.origin}${location.pathname}` !== key || !videos.length)
          return;
        cachedSniff = { key, videos, expiresAt: cacheExpiresAt(videos) };
      })
      .catch(() => {});
  }
  const sniff = pendingSniff;
  const isCurrent = () => sniff.generation === lookupGeneration && `${location.origin}${location.pathname}` === key;
  try {
    const videos = await sniff.result;
    return isCurrent() ? videos : [];
  } catch (error) {
    if (!isCurrent()) return [];
    throw error;
  } finally {
    if (pendingSniff === sniff) pendingSniff = undefined;
  }
}
