import { fetchPageViaExtension } from '../shared/extFetch';
import { variantsToSiteVideos } from '../shared/hlsMaster';
import type { SiteVideoInfo } from '../types';

const F4_HOST = /(^|\.)(f4scdn\.com|fast4s\.xyz|f2stb\.com|f4stream\.com|f4s\.top|f4splay\.vip)$/i;
const LOOKUP = { timeoutMs: 6000 };

/** Only follow HTTPS links on F4's embed and media hosts. */
function f4Url(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && F4_HOST.test(url.hostname)
      ? url
      : null;
  } catch {
    return null;
  }
}

/** The main player uses /e/<id>. Other iframes on a watch page include trailers and ads. */
function isF4Embed(raw: string): boolean {
  const url = f4Url(raw);
  return !!url && /^\/e\/[\w-]+\/?$/.test(url.pathname);
}

/** Request the same non-view-counting preload as the embedded player. */
function warmupUrl(html: string, playerUrl: string): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const player = doc.querySelector<HTMLElement>('[data-player][data-api]');
  const path = player?.dataset.api;
  if (!path || !/^\/api\/play\/[\w-]+$/.test(path)) return null;
  if (player.dataset.state && player.dataset.state !== 'ready') return null;
  const api = new URL(path, playerUrl);
  api.search = new URLSearchParams({ ab: '0', ad: '0', r: location.origin + '/', w: '1' }).toString();
  return api.href;
}

/** Resolve the active F4 embed using the redirected player's origin for all CDN requests. */
export async function resolveF4Videos(embed: string, label: string, title: string): Promise<SiteVideoInfo[]> {
  if (!isF4Embed(embed)) return [];
  const player = await fetchPageViaExtension(embed, { Referer: location.origin + '/' }, LOOKUP);
  if (!isF4Embed(player.url)) return [];
  const api = warmupUrl(player.text, player.url);
  if (!api) return [];

  const response = await fetchPageViaExtension(api, { Referer: player.url, Accept: 'application/json' }, LOOKUP);
  if (new URL(response.url).origin !== new URL(player.url).origin) return [];
  const data = JSON.parse(response.text);
  const src = typeof data?.src === 'string' && f4Url(data.src);
  if (!src) return [];

  const origin = new URL(player.url).origin;
  const headers = { Origin: origin, Referer: origin + '/' };
  if (data.type === 'file') {
    return [{ videoUrl: src.href, quality: label, format: 'mp4', title, headers }];
  }

  // F4 serves the same signed stream as playlist.txt (PNG names) and playlist.m3u8 (TS names).
  // Request the standard manifest so the downloader can follow its relative variant and segment URIs.
  src.pathname = src.pathname.replace(/\/playlist\.txt$/i, '/playlist.m3u8');
  if (!/\.m3u8$/i.test(src.pathname)) return [];
  const master = await fetchPageViaExtension(src.href, headers, LOOKUP);
  if (!f4Url(master.url) || !/^#EXTM3U\s/.test(master.text.trimStart())) return [];
  const isMedia = /^#EXTINF:/m.test(master.text);
  return variantsToSiteVideos(master.url, master.text, title, { headers })
    .filter(item => (isMedia || item.videoUrl !== master.url) && f4Url(item.videoUrl)?.pathname.endsWith('.m3u8'))
    .map(item => ({ ...item, quality: item.quality === 'default' ? label : label + ' ' + item.quality }));
}
