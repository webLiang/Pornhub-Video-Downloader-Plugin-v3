import type { SiteVideoInfo } from '../types';
import { createCachedGetter } from '../shared/createCachedGetter';
import { waitForDomReady } from '../shared/dom';
import { fetchPageViaExtension, fetchTextPreferPage } from '../shared/extFetch';
import { isNjavWatchPath, readNjavPlayerFrameSrc } from './extractWatch';

/** Keep a player frame alive so helvid fetches run with the upload18 origin. */
function ensureUpload18Frame(code: string): void {
  const frameId = 'vd-u18-player';
  let frame = document.getElementById(frameId) as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = frameId;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-9999px;top:0;border:0;opacity:0';
    (document.documentElement || document.body).appendChild(frame);
  }
  const src = `https://upload18.to/play/index/${encodeURIComponent(code)}`;
  if (frame.src !== src) frame.src = src;
}
import { buildNjavFileName, resolveNjavVideos } from './resolveVideos';

/**
 * Sniff NJAV watch pages. The `/vv/` document points at `/jm/`, which redirects to the file host.
 */
async function resolveNjavUrls(): Promise<SiteVideoInfo[]> {
  if (!isNjavWatchPath(location.pathname)) return [];
  await waitForDomReady();
  const pageHtml = document.documentElement?.innerHTML || '';
  try {
    return await resolveNjavVideos({
      pageHtml,
      pageUrl: location.href,
      title: buildNjavFileName(),
      frameSrc: readNjavPlayerFrameSrc(),
      onPlayerCode: ensureUpload18Frame,
      fetchText: (url, headers) => fetchTextPreferPage(url, headers),
      fetchHop: (url, headers) => fetchPageViaExtension(url, headers, { credentials: 'include' }),
    });
  } catch (error) {
    console.warn('[njav] player resolution failed, retry on the next sniff', error);
    return [];
  }
}

export const getNjavUrls = createCachedGetter(resolveNjavUrls);
