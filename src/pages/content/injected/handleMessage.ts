// import exampleThemeStorage from '@src/shared/storages/exampleThemeStorage';
import hostMapGetUrls from './hostMapGetUrls';
import { getHuangguoSeries } from './sites/huangguo/getUrls';
import huangguoDomains from './sites/huangguo/domains.json';
import { curTopDomain } from '@src/shared/utils';
import { AV01_CDN_ORIGIN } from './sites/av01/extractWatch';
import { AV01_WSS_BRIDGE, encodeAv01WssBytes } from '@src/shared/av01Wss';
import refreshOnUpdate from 'virtual:reload-on-update-in-view';

refreshOnUpdate('pages/content/injected/toggleTheme');
// Warm the resource cache without leaking a failed network request as an
// unhandled rejection. Opening the popup can retry and report the error.
void (async () => {
  try {
    await hostMapGetUrls[curTopDomain]?.getUrls();
  } catch (error) {
    console.warn('[content] resource preload failed', error);
  }
})();

async function handleMessage() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('recived message:', message, sender);
    if (sender.id != chrome.runtime.id) {
      // Accept only messages from our extension
      return false;
    }
    // Only return true for async get_video_info; otherwise the sendMessage channel stays open
    // and popup → background download-queue-* messages never get sendResponse.
    if (message.command === 'get_video_info') {
      void (async function () {
        const pageTitle = document.title || '';
        try {
          const videoUrls = await hostMapGetUrls[curTopDomain]?.getUrls({
            forceRefresh: message.forceRefresh === true,
          });
          const huangguoSeries = huangguoDomains.includes(curTopDomain) ? getHuangguoSeries() : null;
          sendResponse({ pageTitle, videoInfos: videoUrls || [], ...(huangguoSeries && { huangguoSeries }) });
        } catch (error) {
          console.warn('[content] resource fetch failed', error);
          sendResponse({ pageTitle, videoInfos: [], error: 'resource-fetch-failed' });
        }
      })();
      return true;
    }
    return false;
  });

  // Helvid rejects extension-origin fetches. chrome.tabs.sendMessage only hits the top frame,
  // so this frame forwards the URL into the upload18 player iframe.
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id != chrome.runtime.id) return false;
    if (message?.type === 'av01-fetch-wss' && typeof message.url === 'string') {
      void requestAv01WssFromPage(message.url).then(result => {
        sendResponse(result);
      });
      return true;
    }
    if (message?.type !== 'av01-fetch-playlist' || typeof message.url !== 'string') {
      return false;
    }
    if (!isAv01PlaylistUrl(message.url)) {
      sendResponse({ ok: false, error: 'unexpected playlist url' });
      return false;
    }
    // The service worker's own fetch is cut off while segment downloads are in
    // flight. This page can read the same playlist directly.
    void fetchAv01Playlist(message.url).then(result => {
      sendResponse(result);
    });
    return true;
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id != chrome.runtime.id || message?.type !== 'u18-fetch' || typeof message.url !== 'string') {
      return false;
    }
    void requestUpload18Fetch(message.url).then(result => {
      sendResponse(result);
    });
    return true;
  });
}

const U18_BRIDGE = 'pornhub-vd-u18';

/** Signed AV01 media playlists live on this CDN, not on the watch page. */
function isAv01PlaylistUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === new URL(AV01_CDN_ORIGIN).hostname &&
      parsed.pathname.toLowerCase().endsWith('.m3u8')
    );
  } catch (error) {
    console.warn('[av01] playlist url rejected', error);
    return false;
  }
}

/**
 * Ask the watch page to open the CDN websocket and return the segment bytes.
 * The socket has to start in the page because the CDN refuses the extension Origin.
 */
function requestAv01WssFromPage(url: string): Promise<{ ok: boolean; data?: string; error?: string }> {
  const id = crypto.randomUUID();
  return new Promise(resolve => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onResult);
      resolve({ ok: false, error: 'wss bridge timeout' });
    }, 45000);
    const onResult = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== location.origin) return;
      const data = event.data as {
        source?: string;
        type?: string;
        id?: string;
        ok?: boolean;
        bytes?: ArrayBuffer;
        error?: string;
      };
      if (data?.source !== AV01_WSS_BRIDGE || data.type !== 'result' || data.id !== id) return;
      window.clearTimeout(timer);
      window.removeEventListener('message', onResult);
      const bytes = data.bytes instanceof ArrayBuffer ? new Uint8Array(data.bytes) : null;
      resolve({
        ok: data.ok === true && !!bytes,
        data: bytes ? encodeAv01WssBytes(bytes) : undefined,
        error: data.error,
      });
    };
    window.addEventListener('message', onResult);
    window.postMessage({ source: AV01_WSS_BRIDGE, type: 'fetch', id, url }, location.origin);
  });
}

/**
 * Read an AV01 playlist from this tab. The CDN answers the page quickly and
 * closes the same request from the service worker after a few seconds.
 */
async function fetchAv01Playlist(
  url: string,
): Promise<{ ok: boolean; status?: number; text?: string; error?: string }> {
  try {
    const response = await fetch(url);
    if (!response.ok) return { ok: false, status: response.status, error: `HTTP ${response.status}` };
    const text = await response.text();
    if (!text.includes('#EXTM3U')) return { ok: false, status: response.status, error: 'not a playlist' };
    return { ok: true, status: response.status, text };
  } catch (error) {
    console.warn('[av01] playlist fetch failed', error);
    return { ok: false, error: error instanceof Error ? error.message : 'playlist fetch failed' };
  }
}

function getHttpsSiteOrigin(url: string, domain: string): string | null {
  try {
    const { protocol, hostname, origin } = new URL(url);
    const sameSite = hostname === domain || hostname.endsWith('.' + domain);
    return protocol === 'https:' && sameSite ? origin : null;
  } catch {
    return null;
  }
}

/** Player documents that can XHR helvid: this frame, or an upload18 iframe inside it. */
function collectUpload18Windows(root: ParentNode, found: Map<Window, string>): void {
  root.querySelectorAll('iframe').forEach(frame => {
    const origin = getHttpsSiteOrigin(frame.src, 'upload18.to');
    if (origin && frame.contentWindow) found.set(frame.contentWindow, origin);
    try {
      if (frame.contentDocument) collectUpload18Windows(frame.contentDocument, found);
    } catch (error) {
      console.warn('[njav] nested player frame is not readable', error);
    }
  });
}

/**
 * Fetch via the player frame and return the bridge payload.
 * Missing frames fail immediately so the downloader can retry until the iframe loads.
 */
function requestUpload18Fetch(url: string): Promise<{ ok: boolean; status?: number; data?: string; error?: string }> {
  const targets = new Map<Window, string>();
  const currentOrigin = getHttpsSiteOrigin(location.href, 'upload18.to');
  if (currentOrigin) targets.set(window, currentOrigin);
  if (getHttpsSiteOrigin(location.href, 'njav.com')) collectUpload18Windows(document, targets);
  if (!targets.size) return Promise.resolve({ ok: false, error: 'no player frame' });

  const id = crypto.randomUUID();
  return new Promise(resolve => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onResult);
      resolve({ ok: false, error: 'player fetch timeout' });
    }, 6000);
    const onResult = (event: MessageEvent) => {
      if (!event.source || targets.get(event.source as Window) !== event.origin) return;
      const data = event.data as {
        source?: string;
        type?: string;
        id?: string;
        ok?: boolean;
        status?: number;
        data?: string;
        error?: string;
      };
      if (
        data?.source !== U18_BRIDGE ||
        data.type !== 'fetch-result' ||
        data.id !== id ||
        typeof data.ok !== 'boolean'
      ) {
        return;
      }
      window.clearTimeout(timer);
      window.removeEventListener('message', onResult);
      resolve({ ok: data.ok, status: data.status, data: data.data, error: data.error });
    };
    window.addEventListener('message', onResult);
    const payload = { source: U18_BRIDGE, type: 'fetch', id, url };
    for (const [target, origin] of targets) target.postMessage(payload, origin);
  });
}

void handleMessage();
