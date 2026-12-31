import {
  HUANGGUO_REQUEST_EVENT,
  HUANGGUO_RESPONSE_EVENT,
  isHuangguoEpisode,
  isHuangguoMediaId,
  fetchHuangguoPlayback,
  type HuangguoPlaybackMedia,
  type HuangguoPlaybackRequest,
  type HuangguoPlaybackResult,
} from './bridge';

const BRIDGE_FLAG = '__videoDownloaderHuangguoBridge';

/** Answer one isolated-world sniff with a fresh playback URL from the page context. */
export async function answerHuangguoPlayback(event: Event): Promise<void> {
  let request: HuangguoPlaybackRequest;
  try {
    request = JSON.parse((event as CustomEvent<string>).detail) as HuangguoPlaybackRequest;
  } catch (error) {
    console.warn('[huangguo] playback request parse failed', error);
    return;
  }
  if (!isPlaybackRequest(request)) return;
  let media: HuangguoPlaybackMedia | null = null;
  if (request.pageUrl === location.href) {
    try {
      media = await fetchHuangguoPlayback(request.id, request.episode, location.origin);
    } catch (error) {
      console.warn('[huangguo] playback request failed', error);
    }
  }
  // A navigation during the request must still answer, or the sniff waits out the timeout.
  if (location.href !== request.pageUrl) media = null;
  const result: HuangguoPlaybackResult = {
    requestId: request.requestId,
    pageUrl: location.href,
    videoUrl: media?.videoUrl,
    headers: media?.headers,
  };
  document.dispatchEvent(new CustomEvent(HUANGGUO_RESPONSE_EVENT, { detail: JSON.stringify(result) }));
}

/** Install once in the MAIN world, where the site has already hooked fetch. */
export function installHuangguoBridge(): void {
  const host = window as Window & { [BRIDGE_FLAG]?: boolean };
  if (host[BRIDGE_FLAG]) return;
  host[BRIDGE_FLAG] = true;
  document.addEventListener(HUANGGUO_REQUEST_EVENT, event => {
    void answerHuangguoPlayback(event);
  });
}

/** Reject a payload that is not a playback sniff for one numeric episode. */
function isPlaybackRequest(value: HuangguoPlaybackRequest): boolean {
  return (
    !!value &&
    typeof value.requestId === 'string' &&
    value.requestId.length > 0 &&
    typeof value.pageUrl === 'string' &&
    isHuangguoMediaId(value.id, 19) &&
    isHuangguoEpisode(value.episode)
  );
}
