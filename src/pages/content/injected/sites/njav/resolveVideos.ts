import { getPageTitleFallback, sanitizeFileName } from '../shared/dom';
import { variantsToSiteVideos, withVariantFallbacks } from '../shared/hlsMaster';
import type { SiteVideoInfo } from '../types';
import { extractSurritPlaylistFromPackedHtml } from '../missav/extractPacked';
import {
  UPLOAD18_PLAY_ORIGIN,
  buildNjavVideoListUrl,
  extractM3u8Urls,
  extractNjavJmPath,
  parseNjavPlayerPaths,
  parseNjavVideoId,
  parseUpload18PlaylistUrl,
  upload18PlayUrlFromPlayerPath,
} from './extractWatch';

type FetchText = (url: string, headers?: Record<string, string>) => Promise<string>;
type FetchHop = (url: string, headers?: Record<string, string>) => Promise<{ text: string; url: string }>;

/** Filesystem-safe title from the watch page heading. */
export function buildNjavFileName(): string {
  const og = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim();
  const h1 = document.querySelector('h1')?.textContent?.trim();
  return sanitizeFileName(og || h1 || getPageTitleFallback()) || getPageTitleFallback() || 'video';
}

/** Origin/Referer for the host that actually serves the playlist. */
function headersFor(pageUrl: string): Record<string, string> {
  const origin = new URL(pageUrl).origin;
  return { Origin: origin, Referer: `${origin}/` };
}

/**
 * Turn player HTML into quality rows: packed surrit playlist first, otherwise the first m3u8.
 */
async function videosFromHtml(
  html: string,
  pageUrl: string,
  title: string,
  fetchText: FetchText,
): Promise<SiteVideoInfo[]> {
  const headers = headersFor(pageUrl);
  const configured = parseUpload18PlaylistUrl(html);
  const surrit = extractSurritPlaylistFromPackedHtml(html);
  const direct = extractM3u8Urls(html);
  const masterUrl = configured || surrit || direct[0];
  if (!masterUrl) return [];

  let playlistText = '';
  try {
    playlistText = await fetchText(masterUrl, headers);
  } catch (error) {
    console.warn('[njav] playlist fetch failed, using URL as-is', error);
  }
  return withVariantFallbacks(variantsToSiteVideos(masterUrl, playlistText, title, { headers }));
}

/**
 * Resolve a NJAV watch page: `/api/v/{id}/videos` → `/vv/` HTML → optional `/jm/` hop.
 */
export async function resolveNjavVideos(args: {
  pageHtml: string;
  pageUrl: string;
  title: string;
  frameSrc?: string | null;
  onPlayerCode?: (code: string) => void;
  fetchText: FetchText;
  fetchHop: FetchHop;
}): Promise<SiteVideoInfo[]> {
  const id = parseNjavVideoId(args.pageHtml);
  if (!id && !args.frameSrc) {
    console.warn('[njav] watch page had no video id');
    return [];
  }

  let playerPaths: string[] = [];
  if (id) {
    const origin = new URL(args.pageUrl).origin;
    try {
      const listText = await args.fetchText(buildNjavVideoListUrl(origin, id));
      playerPaths = parseNjavPlayerPaths(listText);
    } catch (error) {
      console.warn('[njav] video list fetch failed', error);
    }
  }
  if (args.frameSrc) playerPaths.push(args.frameSrc);
  if (!playerPaths.length) return [];

  for (const playerPath of playerPaths) {
    let playerUrl: string;
    let playerHtml = '';
    try {
      const url = new URL(playerPath, args.pageUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
      playerUrl = url.href;
      const playerCode = url.pathname.match(/\/vv\/([^/]+)\/?$/)?.[1];
      if (playerCode) args.onPlayerCode?.(decodeURIComponent(playerCode));
      playerHtml = await args.fetchText(playerUrl);
    } catch (error) {
      console.warn('[njav] player page fetch failed', error);
      continue;
    }

    const upload18Url = upload18PlayUrlFromPlayerPath(playerUrl);
    if (upload18Url) {
      try {
        const playHtml = await args.fetchText(upload18Url, headersFor(UPLOAD18_PLAY_ORIGIN));
        const fromPlayer = await videosFromHtml(playHtml, UPLOAD18_PLAY_ORIGIN, args.title, args.fetchText);
        if (fromPlayer.length) return fromPlayer;
      } catch (error) {
        console.warn('[njav] upload18 player fetch failed', error);
      }
    }

    const direct = await videosFromHtml(playerHtml, playerUrl, args.title, args.fetchText);
    if (direct.length) return direct;

    const jmPath = extractNjavJmPath(playerHtml);
    if (!jmPath) continue;
    try {
      const hop = await args.fetchHop(new URL(jmPath, playerUrl).href, headersFor(playerUrl));
      const hopped = await videosFromHtml(hop.text, hop.url, args.title, args.fetchText);
      if (hopped.length) return hopped;
      console.warn('[njav] player hop had no playlist', new URL(hop.url).origin);
    } catch (error) {
      console.warn('[njav] player hop failed', error);
    }
  }

  return [];
}
