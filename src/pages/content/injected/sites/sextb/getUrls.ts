import { sanitizeDownloadFilenameStem } from '@src/shared/utils/sanitizeDownloadFilename';
import { waitForDomReady } from '../shared/dom';
import type { SiteVideoInfo } from '../types';
import { resolveF4Videos } from './resolveVideos';

const FRAME = '#sextb-player iframe[src]';
const ACTIVE = '.episode-list button.btn-player.episode.active[data-id]';
// F4 issues signed URLs. Reuse the preload briefly and never share it across player replacements.
const CACHE_MS = 5 * 60_000;
type Lookup = {
  frame: HTMLIFrameElement;
  embed: string;
  label: string;
  expires: number;
  result: Promise<SiteVideoInfo[]>;
};
let lookup: Lookup | undefined;

/** Read the real episode button, ignoring the group toggle that is also marked active on multi-part pages. */
function selectedF4(): string {
  const text = document.querySelector(ACTIVE)?.textContent?.trim().replace(/\s+/g, ' ') || '';
  return /^F4(?: #[\w-]+)?$/i.test(text) ? text : '';
}

/** SexTB inserts the player after an AJAX request, and replaces it on every server or part switch. */
export async function getSextbUrls(options?: { forceRefresh?: boolean }): Promise<SiteVideoInfo[]> {
  await waitForDomReady();
  const player = document.getElementById('sextb-player');
  if (!player) return [];
  const deadline = Date.now() + 8000;
  while (player.querySelector('.loading-player') && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const frame = document.querySelector<HTMLIFrameElement>(FRAME);
  const label = selectedF4();
  if (!frame || !label) return [];

  const embed = frame.src;
  if (
    options?.forceRefresh ||
    lookup?.frame !== frame ||
    lookup.embed !== embed ||
    lookup.label !== label ||
    lookup.expires <= Date.now()
  ) {
    const part = label.slice(2);
    const title = sanitizeDownloadFilenameStem(document.title || location.pathname.slice(1), 180) + part;
    lookup = { frame, embed, label, expires: Date.now() + CACHE_MS, result: resolveF4Videos(embed, label, title) };
  }
  const current = lookup;
  try {
    const videos = await current.result;
    if (
      current !== lookup ||
      frame !== document.querySelector(FRAME) ||
      frame.src !== embed ||
      selectedF4() !== label
    ) {
      return [];
    }
    if (!videos.length) lookup = undefined;
    return videos;
  } catch (error) {
    if (current !== lookup) return [];
    lookup = undefined;
    throw error;
  }
}
