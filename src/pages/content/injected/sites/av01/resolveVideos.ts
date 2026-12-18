import { getPageTitleFallback, sanitizeFileName } from '../shared/dom';
import { variantsToSiteVideos, withVariantFallbacks } from '../shared/hlsMaster';
import type { SiteVideoInfo } from '../types';
import {
  AV01_GEO_URL,
  buildAv01CdnAccessUrl,
  buildAv01DownloadUrl,
  buildAv01GeneratedVariantUrl,
  buildAv01Hb,
  buildAv01MasterUrl,
  parseAv01AccessToken,
  parseAv01Geo,
  parseAv01VideoId,
  parseAv01VideoMeta,
  type Av01VideoMeta,
} from './extractWatch';

/** True when a lookup body is an HLS playlist rather than an error page or empty timeout. */
function isAv01HlsPlaylist(text: string): boolean {
  return /^#EXTM3U(?:\r?\n|$)/.test(text.trimStart());
}

/** Prefer the API title; the SPA document title is still the shell until hydration. */
export function buildAv01FileName(meta?: Pick<Av01VideoMeta, 'dvdId' | 'title'> | null): string {
  const fromApi = [meta?.dvdId, meta?.title].filter(Boolean).join(' ');
  const og = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim();
  const h1 = document.querySelector('h1')?.textContent?.trim();
  return sanitizeFileName(fromApi || og || h1 || getPageTitleFallback()) || getPageTitleFallback() || 'video';
}

/**
 * Resolve AV01 watch-page HLS.
 * The player appends access_token onto each media playlist; without it, fMP4 segments return 403.
 * Flow 3 titles need `transport=wss` on cdn-access. Their segment bytes are fetched later
 * on the CDN websocket; the playlist URL itself stays HTTP.
 * When the public master stalls, the signed CDN `gen-variant` playlist is used instead.
 */
export async function resolveAv01Videos(args: {
  origin: string;
  pathname: string;
  fetchText: (url: string) => Promise<string>;
}): Promise<SiteVideoInfo[]> {
  const videoId = parseAv01VideoId(args.pathname);
  if (!videoId) return [];

  const [metadataText, geoText] = await Promise.all([
    args.fetchText(new URL(`/api/v1/videos/${videoId}`, args.origin).href),
    args.fetchText(AV01_GEO_URL),
  ]);
  const meta = parseAv01VideoMeta(metadataText);
  if (!meta) {
    console.warn('[av01] video metadata missing storage_base or hls_layout');
    return [];
  }

  const geo = parseAv01Geo(geoText);
  if (!geo) {
    console.warn('[av01] geo token missing');
    return [];
  }

  const hb = await buildAv01Hb(meta.storageBase, meta.hlsLayout);
  // The public master is content-addressed by hb. Signing it defeats the site's
  // cache and is unnecessary; only the actual download playlists need a token.
  const masterUrl = buildAv01MasterUrl(args.origin, meta.id, hb);
  const accessPromise = args.fetchText(buildAv01CdnAccessUrl(meta.id, geo, meta.forcedFlow === 3 ? 'wss' : undefined));
  // A stalled master must not reject the access-token request. Titles such as
  // SQTE-743 keep the master pending while the CDN variant is already ready.
  const masterPromise = args.fetchText(masterUrl).then(
    text => text,
    error => {
      console.warn('[av01] master playlist lookup failed', error);
      return '';
    },
  );
  const [accessText, masterText] = await Promise.all([accessPromise, masterPromise]);
  const accessToken = parseAv01AccessToken(accessText);
  if (!accessToken) {
    console.warn('[av01] cdn-access returned no access_token');
    return [];
  }

  let playlistUrl = masterUrl;
  let playlistText = masterText;
  if (!isAv01HlsPlaylist(playlistText)) {
    playlistUrl = buildAv01GeneratedVariantUrl(meta.id, hb, accessToken);
    try {
      playlistText = await args.fetchText(playlistUrl);
    } catch (error) {
      console.warn('[av01] generated variant lookup failed', error);
      return [];
    }
  }

  if (!isAv01HlsPlaylist(playlistText)) {
    console.warn('[av01] playlist endpoint did not return HLS');
    return [];
  }

  const headers = { Origin: args.origin, Referer: `${args.origin}/` };
  const title = buildAv01FileName(meta);
  const items = variantsToSiteVideos(playlistUrl, playlistText, title, { headers }).map(item => ({
    ...item,
    videoUrl: buildAv01DownloadUrl(item.videoUrl, accessToken),
  }));
  return withVariantFallbacks(items);
}
