import { getPageTitleFallback, sanitizeFileName } from '../shared/dom';
import type { SiteVideoInfo } from '../types';
import { fetchTextPreferPage } from '../shared/extFetch';
import { variantsToSiteVideos, withVariantFallbacks } from '../shared/hlsMaster';
import {
  buildSurritQualityUrls,
  extractPackedQualityLabels,
  extractPackedSurritMediaUrls,
  extractSurritPlaylistFromPackedHtml,
  surritOriginFromPlaylistUrl,
  uuidFromSurritPlaylistUrl,
} from './extractPacked';

/** Build a filesystem-safe title from the MissAV watch page. */
export function buildMissavFileName(): string {
  const og = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim();
  const h1 = document.querySelector('h1')?.textContent?.trim();
  return sanitizeFileName(og || h1 || getPageTitleFallback()) || getPageTitleFallback();
}

/**
 * Expand a surrit master playlist into quality rows.
 * Falls back to the packer's own media URLs when the CDN fetch fails, so a recent
 * subdomain host is not rewritten back to the apex bucket.
 */
export async function resolveMissavVideosFromHtml(html: string, title: string): Promise<SiteVideoInfo[]> {
  const masterUrl = extractSurritPlaylistFromPackedHtml(html);
  if (!masterUrl) return [];

  try {
    const text = await fetchTextPreferPage(masterUrl);
    const items = variantsToSiteVideos(masterUrl, text, title);
    if (items.length) return withVariantFallbacks(items);
  } catch (error) {
    console.warn('[missav] master playlist fetch failed, using packed qualities', error);
  }

  const packedMedia = extractPackedSurritMediaUrls(html);
  if (packedMedia.length) {
    return withVariantFallbacks(
      packedMedia.map(item => ({
        quality: item.quality,
        videoUrl: item.url,
        format: 'm3u8' as const,
        title,
      })),
    );
  }

  const uuid = uuidFromSurritPlaylistUrl(masterUrl);
  const qualities = extractPackedQualityLabels(html);
  if (uuid && qualities.length) {
    return withVariantFallbacks(
      buildSurritQualityUrls(uuid, qualities, surritOriginFromPlaylistUrl(masterUrl)).map((videoUrl, index) => ({
        quality: qualities[index],
        videoUrl,
        format: 'm3u8' as const,
        title,
      })),
    );
  }

  return [
    {
      quality: 'default',
      videoUrl: masterUrl,
      format: 'm3u8',
      title,
    },
  ];
}
