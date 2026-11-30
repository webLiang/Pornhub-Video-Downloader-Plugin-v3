/**
 * MAIN-world fetch bridge for upload18 / helvid.
 * Extension service-worker fetches send Sec-Fetch-Site: none and get 403.
 * This runs inside the player document and uses the page's own XHR, which helvid accepts.
 * The parent njav frame posts the request in; chrome.tabs.sendMessage only reaches the top frame.
 */
const BRIDGE = 'pornhub-vd-u18';

type FetchRequest = {
  source: typeof BRIDGE;
  type: 'fetch';
  id: string;
  url: string;
};

/** Saved before the player patches XMLHttpRequest. */
const nativeOpen = XMLHttpRequest.prototype.open;
const nativeSend = XMLHttpRequest.prototype.send;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function isFetchRequest(data: unknown): data is FetchRequest {
  if (!data || typeof data !== 'object') return false;
  const message = data as Partial<FetchRequest>;
  return (
    message.source === BRIDGE &&
    message.type === 'fetch' &&
    typeof message.id === 'string' &&
    typeof message.url === 'string'
  );
}

function parseHttpsSiteUrl(url: string, domain: string): URL | null {
  try {
    const parsed = new URL(url);
    const sameSite = parsed.hostname === domain || parsed.hostname.endsWith('.' + domain);
    return parsed.protocol === 'https:' && sameSite && !parsed.username && !parsed.password ? parsed : null;
  } catch {
    return null;
  }
}

/** Allow requests from this player document or its NJAV parent. */
function isTrustedCaller(event: MessageEvent): boolean {
  if (event.source === window) return event.origin === window.location.origin;
  return (
    window.parent !== window && event.source === window.parent && Boolean(parseHttpsSiteUrl(event.origin, 'njav.com'))
  );
}

/**
 * Read a helvid URL the same way the player does: credentialed XHR from this document.
 */
function readUrl(url: string): Promise<{ status: number; bytes: Uint8Array }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    nativeOpen.call(xhr, 'GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.withCredentials = true;
    xhr.onload = () => {
      if (!parseHttpsSiteUrl(xhr.responseURL, 'helvid.com')) {
        reject(new Error('player response host not allowed'));
        return;
      }
      const body = xhr.response instanceof ArrayBuffer ? xhr.response : new ArrayBuffer(0);
      resolve({ status: xhr.status, bytes: new Uint8Array(body) });
    };
    xhr.onerror = () => reject(new Error('player xhr failed'));
    nativeSend.call(xhr);
  });
}

if (!(window as unknown as { __u18FetchBridge?: boolean }).__u18FetchBridge) {
  (window as unknown as { __u18FetchBridge?: boolean }).__u18FetchBridge = true;
  window.addEventListener('message', event => {
    if (!isTrustedCaller(event) || !isFetchRequest(event.data)) return;
    const { id, url } = event.data;
    const mediaUrl = parseHttpsSiteUrl(url, 'helvid.com');
    if (!mediaUrl) return;
    const replyTo = event.source as Window;
    void (async () => {
      try {
        const { status, bytes } = await readUrl(mediaUrl.href);
        replyTo.postMessage(
          {
            source: BRIDGE,
            type: 'fetch-result',
            id,
            ok: status >= 200 && status < 300,
            status,
            data: bytesToBase64(bytes),
          },
          event.origin,
        );
      } catch (error) {
        replyTo.postMessage(
          {
            source: BRIDGE,
            type: 'fetch-result',
            id,
            ok: false,
            status: 0,
            error: error instanceof Error ? error.message : String(error),
          },
          event.origin,
        );
      }
    })();
  });
}

export {};
