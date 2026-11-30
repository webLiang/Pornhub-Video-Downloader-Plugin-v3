import { getPageTitleFallback, sanitizeFileName } from '../shared/dom';
import { variantsToSiteVideos, withVariantFallbacks } from '../shared/hlsMaster';
import type { SiteVideoInfo } from '../types';
import {
  AV01_GEO_URL,
  buildAv01CdnAccessUrl,
  buildAv01DownloadUrl,
  buildAv01Hb,
  buildAv01MasterUrl,
  parseAv01AccessToken,
  parseAv01Geo,
  parseAv01VideoId,
  parseAv01VideoMeta,
  type Av01VideoMeta,
} from './extractWatch';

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
  const [accessText, playlistText] = await Promise.all([
    args.fetchText(buildAv01CdnAccessUrl(meta.id, geo)),
    args.fetchText(masterUrl),
  ]);
  const accessToken = parseAv01AccessToken(accessText);
  if (!accessToken) {
    console.warn('[av01] cdn-access returned no access_token');
    return [];
  }

  if (!/^#EXTM3U(?:\r?\n|$)/.test(playlistText.trimStart())) {
    console.warn('[av01] playlist endpoint did not return HLS');
    return [];
  }

  const headers = { Origin: args.origin, Referer: `${args.origin}/` };
  const title = buildAv01FileName(meta);
  const items = variantsToSiteVideos(masterUrl, playlistText, title, { headers }).map(item => ({
    ...item,
    videoUrl: buildAv01DownloadUrl(item.videoUrl, accessToken),
  }));
  return withVariantFallbacks(items);
}
