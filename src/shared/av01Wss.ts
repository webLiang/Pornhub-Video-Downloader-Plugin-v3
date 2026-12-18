import { AV01_CDN_ORIGIN } from '@src/pages/content/injected/sites/av01/extractWatch';

/** postMessage channel between the AV01 page and the extension content script. */
export const AV01_WSS_BRIDGE = 'pornhub-vd-av01-wss';

/**
 * Encode segment bytes so they survive chrome.runtime.sendMessage.
 * That channel JSON-serializes an ArrayBuffer into an empty object.
 */
export function encodeAv01WssBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/** Decode the base64 payload returned by the watch page or the offscreen frame. */
export function decodeAv01WssBytes(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch (error) {
    console.warn('[av01] wss payload decode failed', error);
    return null;
  }
}

/** Player websocket opcodes. 1 opens a file, 3 acks bytes, 129/130/133/131 carry the body. */
const AV01_WSS_OPEN = 1;
const AV01_WSS_ACK = 3;
const AV01_WSS_HEADER = 129;
const AV01_WSS_DATA = 130;
const AV01_WSS_END = 131;
const AV01_WSS_ERROR = 132;
const AV01_WSS_DATA_FINAL = 133;
const AV01_WSS_ACK_BYTES = 131072;

/** Read `sub` from an AV01 access token. A `wss:` subject means the file is not on HTTP. */
function av01AccessTokenSubject(token: string): string | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { sub?: unknown };
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch (error) {
    console.warn('[av01] access token subject unreadable', error);
    return null;
  }
}

/**
 * File name the player sends on the CDN websocket for a flow=3 segment.
 * Ordinary HLS tokens stay on HTTP `/hls/{file}` and return null here.
 * `ro=0` is kept because the lowest rendition is addressed with that flag.
 */
export function av01WssRequestPath(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    console.warn('[av01] wss url rejected', error);
    return null;
  }
  const cdnHost = new URL(AV01_CDN_ORIGIN).hostname;
  if (parsed.protocol !== 'https:' || parsed.hostname !== cdnHost) return null;
  const token = parsed.searchParams.get('access_token');
  if (!token || !av01AccessTokenSubject(token)?.startsWith('wss:')) return null;
  const name = parsed.pathname.match(/\/([A-Za-z0-9][A-Za-z0-9_.-]*\.(?:m4s|mp4|ts))$/i)?.[1];
  if (!name) return null;
  return parsed.searchParams.get('ro') === '0' ? `${name}?ro=0` : name;
}

/** Build one AV01 websocket frame: opcode, big-endian request id, then an optional payload. */
function av01WssFrame(opcode: number, id: number, payload?: Uint8Array): Uint8Array {
  const body = payload || new Uint8Array(0);
  const frame = new Uint8Array(5 + body.byteLength);
  frame[0] = opcode;
  new DataView(frame.buffer).setUint32(1, id >>> 0);
  if (body.byteLength) frame.set(body, 5);
  return frame;
}

/**
 * Download one flow=3 init or media segment from `wss://<cdn>/wss/v1`.
 * Must run in the watch page: the CDN rejects a chrome-extension Origin.
 * The access token on the playlist line is the socket credential, and the
 * request text is the file name. Returns null when the URL is ordinary HTTP.
 */
export async function fetchAv01WssSegment(url: string, signal?: AbortSignal): Promise<Uint8Array | null> {
  const requestPath = av01WssRequestPath(url);
  if (!requestPath) return null;
  const token = new URL(url).searchParams.get('access_token') || '';
  const socketUrl = new URL('/wss/v1', url);
  socketUrl.protocol = 'wss:';
  socketUrl.search = '';
  socketUrl.hash = '';
  socketUrl.searchParams.set('access_token', token);

  return await new Promise((resolve, reject) => {
    let settled = false;
    let ws: WebSocket | undefined;
    const finish = (error?: Error, bytes?: Uint8Array) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      try {
        ws?.close();
      } catch (closeError) {
        console.warn('[av01] wss close failed', closeError);
      }
      if (error) reject(error);
      else resolve(bytes || new Uint8Array(0));
    };
    const onAbort = () => finish(new DOMException('The operation was aborted.', 'AbortError'));
    if (signal?.aborted) {
      finish(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', onAbort);
    try {
      ws = new WebSocket(socketUrl.href);
    } catch (error) {
      finish(error instanceof Error ? error : new Error('AV01 wss connect failed'));
      return;
    }
    ws.binaryType = 'arraybuffer';
    const chunks: Uint8Array[] = [];
    let received = 0;
    let acked = 0;
    const sendAck = () => {
      if (!ws || received === acked || ws.readyState !== WebSocket.OPEN) return;
      const frame = new Uint8Array(13);
      frame[0] = AV01_WSS_ACK;
      new DataView(frame.buffer).setBigUint64(5, BigInt(received));
      acked = received;
      ws.send(frame);
    };
    ws.addEventListener('open', () => {
      ws?.send(av01WssFrame(AV01_WSS_OPEN, 1, new TextEncoder().encode(requestPath)));
    });
    ws.addEventListener('message', event => {
      if (settled) return;
      const data = event.data;
      if (!(data instanceof ArrayBuffer) || data.byteLength < 5) return;
      const view = new DataView(data);
      const opcode = view.getUint8(0);
      if (opcode === AV01_WSS_HEADER) {
        if (data.byteLength < 7) return;
        const status = view.getUint16(5);
        if (status < 200 || status >= 300) finish(new Error(`AV01 wss segment HTTP ${status}`));
        return;
      }
      if (opcode === AV01_WSS_DATA || opcode === AV01_WSS_DATA_FINAL) {
        chunks.push(new Uint8Array(data.slice(5)));
        received += data.byteLength - 5;
        if (opcode === AV01_WSS_DATA_FINAL || received - acked >= AV01_WSS_ACK_BYTES) sendAck();
        return;
      }
      if (opcode === AV01_WSS_END) {
        sendAck();
        const total = chunks.reduce((sum, part) => sum + part.byteLength, 0);
        const bytes = new Uint8Array(total);
        let offset = 0;
        for (const part of chunks) {
          bytes.set(part, offset);
          offset += part.byteLength;
        }
        finish(undefined, bytes);
        return;
      }
      if (opcode === AV01_WSS_ERROR) {
        const status = data.byteLength >= 7 ? view.getUint16(5) : 0;
        finish(new Error(`AV01 wss segment failed (${status})`));
      }
    });
    ws.addEventListener('error', () => {
      finish(new Error('AV01 wss segment connection failed'));
    });
    ws.addEventListener('close', () => {
      if (!settled) finish(new Error('AV01 wss segment connection closed'));
    });
  });
}
