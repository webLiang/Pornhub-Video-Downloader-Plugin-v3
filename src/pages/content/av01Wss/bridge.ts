/**
 * Page-world listener for AV01 flow=3 segments.
 * Loaded with a dynamic import because content scripts cannot use static import.
 */
import { AV01_WSS_BRIDGE, fetchAv01WssSegment } from '@src/shared/av01Wss';

type WssRequest = {
  source: typeof AV01_WSS_BRIDGE;
  type: 'fetch' | 'ping';
  id: string;
  url?: string;
};

/**
 * Accept only a fetch posted by this document.
 * The isolated content script is the caller; the CDN checks this page's Origin.
 */
function isWssRequest(event: MessageEvent): event is MessageEvent<WssRequest> {
  if (event.source !== window || event.origin !== window.location.origin) return false;
  const data = event.data as Partial<WssRequest> | null;
  return (
    !!data &&
    data.source === AV01_WSS_BRIDGE &&
    data.type === 'fetch' &&
    typeof data.id === 'string' &&
    typeof data.url === 'string'
  );
}

/** Send a bridge result back to this document. */
function replyWss(event: MessageEvent, payload: Record<string, unknown>): void {
  if (event.source !== window) return;
  window.postMessage(payload, event.origin);
}

/**
 * Read one flow=3 segment inside the watch page and hand the bytes back.
 * A service-worker socket is refused because its Origin is the extension.
 */
function installAv01WssBridge(): void {
  window.addEventListener('message', event => {
    if (!isWssRequest(event)) return;
    const { id, url } = event.data;
    if (typeof url !== 'string') return;
    void fetchAv01WssSegment(url)
      .then(bytes => {
        if (!bytes) {
          replyWss(event, { source: AV01_WSS_BRIDGE, type: 'result', id, ok: false, error: 'not a wss segment' });
          return;
        }
        replyWss(event, { source: AV01_WSS_BRIDGE, type: 'result', id, ok: true, bytes: bytes.buffer });
      })
      .catch(error => {
        console.warn('[av01] wss segment failed', error);
        replyWss(event, {
          source: AV01_WSS_BRIDGE,
          type: 'result',
          id,
          ok: false,
          error: error instanceof Error ? error.message : 'wss segment failed',
        });
      });
  });
}

if (!(window as unknown as { __av01WssBridge?: boolean }).__av01WssBridge) {
  (window as unknown as { __av01WssBridge?: boolean }).__av01WssBridge = true;
  installAv01WssBridge();
}
