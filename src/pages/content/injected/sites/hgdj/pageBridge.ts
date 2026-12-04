import {
  HGDJ_DEVICE_KEY,
  HGDJ_REQUEST_EVENT,
  HGDJ_RESPONSE_EVENT,
  HGDJ_TOKEN_KEY,
  hgdjPlayHeaders,
  isHgdjDeviceId,
  isHgdjSessionToken,
  readHgdjDramaTitle,
  readHgdjPlayMedia,
  readHgdjStoredValue,
  type HgdjPlaybackRequest,
  type HgdjPlaybackResult,
} from './bridge';

const BRIDGE_FLAG = '__videoDownloaderHgdjBridge';

/** Ask the page origin for the current episode playlist using the session the player already created. */
export async function fetchHgdjPlayback(request: HgdjPlaybackRequest): Promise<HgdjPlaybackResult> {
  const empty: HgdjPlaybackResult = { requestId: request.requestId, pageUrl: location.href };
  const token = readHgdjStoredValue(localStorage.getItem(HGDJ_TOKEN_KEY));
  const deviceId = localStorage.getItem(HGDJ_DEVICE_KEY) || '';
  if (!isHgdjSessionToken(token) || !isHgdjDeviceId(deviceId)) {
    console.warn('[hgdj] playback session missing');
    return empty;
  }
  if (location.href !== request.pageUrl) return empty;
  const headers = hgdjPlayHeaders(token, deviceId, request.client);
  const playbackClient = request.client === 'pc' ? 'pc' : 'h5';
  try {
    const [playResponse, dramaResponse] = await Promise.all([
      fetch(`${location.origin}/api/v1/episodes/${request.episodeId}/play?playback_client=${playbackClient}`, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        headers,
      }),
      fetch(`${location.origin}/api/v1/dramas/${request.dramaId}`, {
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        headers,
      }),
    ]);
    if (!playResponse.ok) {
      console.warn('[hgdj] playback http status', playResponse.status);
      return empty;
    }
    const media = readHgdjPlayMedia(await playResponse.json(), request.episodeId, location.origin);
    if (!media || location.href !== request.pageUrl) return empty;
    let title: string | undefined;
    if (dramaResponse.ok) {
      title = readHgdjDramaTitle(await dramaResponse.json()) || undefined;
    } else {
      console.warn('[hgdj] drama title http status', dramaResponse.status);
    }
    return {
      requestId: request.requestId,
      pageUrl: location.href,
      videoUrl: media.videoUrl,
      fallbackUrls: media.fallbackUrls,
      title,
      episode: request.episode,
    };
  } catch (error) {
    console.warn('[hgdj] playback request failed', error);
    return empty;
  }
}

/** Answer one isolated-world sniff. A navigation still answers so the sniff does not wait out the timeout. */
export async function answerHgdjPlayback(event: Event): Promise<void> {
  let request: HgdjPlaybackRequest;
  try {
    request = JSON.parse((event as CustomEvent<string>).detail) as HgdjPlaybackRequest;
  } catch (error) {
    console.warn('[hgdj] playback request parse failed', error);
    return;
  }
  if (!isPlaybackRequest(request)) return;
  const result = await fetchHgdjPlayback(request);
  if (location.href !== request.pageUrl) {
    result.videoUrl = undefined;
    result.fallbackUrls = undefined;
  }
  document.dispatchEvent(new CustomEvent(HGDJ_RESPONSE_EVENT, { detail: JSON.stringify(result) }));
}

/** Install once in the MAIN world, where the page session and API origin are available. */
export function installHgdjBridge(): void {
  const host = window as Window & { [BRIDGE_FLAG]?: boolean };
  if (host[BRIDGE_FLAG]) return;
  host[BRIDGE_FLAG] = true;
  document.addEventListener(HGDJ_REQUEST_EVENT, event => {
    void answerHgdjPlayback(event);
  });
}

/** Reject a payload that is not one player-page sniff. */
function isPlaybackRequest(value: HgdjPlaybackRequest): boolean {
  return (
    !!value &&
    typeof value.requestId === 'string' &&
    value.requestId.length > 0 &&
    typeof value.pageUrl === 'string' &&
    (value.client === 'pc' || value.client === 'h5') &&
    typeof value.dramaId === 'string' &&
    /^[1-9]\d{0,18}$/.test(value.dramaId) &&
    typeof value.episodeId === 'string' &&
    /^[1-9]\d{0,18}$/.test(value.episodeId) &&
    Number.isSafeInteger(value.episode) &&
    value.episode > 0
  );
}
