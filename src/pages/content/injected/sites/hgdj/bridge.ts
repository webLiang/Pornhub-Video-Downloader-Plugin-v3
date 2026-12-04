export const HGDJ_REQUEST_EVENT = 'video-downloader:hgdj:request';
export const HGDJ_RESPONSE_EVENT = 'video-downloader:hgdj:response';

/** Match the page client timeout for one play request plus the drama title. */
export const HGDJ_PLAYBACK_TIMEOUT_MS = 12000;

export const HGDJ_TOKEN_KEY = 'duanju_token';
export const HGDJ_DEVICE_KEY = 'duanju_device_id';

export interface HgdjPlayerQuery {
  dramaId: string;
  episodeId: string;
  episode: number;
  client: 'pc' | 'h5';
}

export interface HgdjPlaybackRequest extends HgdjPlayerQuery {
  requestId: string;
  pageUrl: string;
}

export interface HgdjPlaybackResult {
  requestId: string;
  pageUrl: string;
  videoUrl?: string;
  fallbackUrls?: string[];
  title?: string;
  episode?: number;
}

/** PC and mobile builds call the same play API with a different client name. */
export function readHgdjPlayerQuery(url: URL): HgdjPlayerQuery | null {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  let client: HgdjPlayerQuery['client'] | null = null;
  if (path === '/pc/pages/player/player') client = 'pc';
  else if (path === '/pages/player/player') client = 'h5';
  if (!client) return null;
  const dramaId = url.searchParams.get('id') || '';
  const episodeId = url.searchParams.get('episodeId') || '';
  if (!isHgdjMediaId(dramaId) || !isHgdjMediaId(episodeId)) return null;
  const episode = Number(url.searchParams.get('episode') || '');
  return {
    dramaId,
    episodeId,
    episode: Number.isSafeInteger(episode) && episode > 0 && episode <= 2147483647 ? episode : 1,
    client,
  };
}

/**
 * Read the session token the H5 stores.
 * The page wraps strings as `{type,data}` and sometimes leaves a raw token.
 */
export function readHgdjStoredValue(raw: string | null): string {
  if (!raw) return '';
  if (!raw.startsWith('{')) return raw;
  try {
    const parsed = JSON.parse(raw) as { type?: unknown; data?: unknown };
    if (parsed && typeof parsed === 'object' && parsed.type === 'string' && typeof parsed.data === 'string') {
      return parsed.data;
    }
  } catch (error) {
    console.warn('[hgdj] stored token envelope parse failed', error);
  }
  return raw;
}

/** Accept the device id the page generates, and reject anything that is not that hex token. */
export function isHgdjDeviceId(value: string): boolean {
  return /^[a-f0-9]{32}$/.test(value);
}

/** Keep bearer tokens short and single-line so they can be sent as a header. */
export function isHgdjSessionToken(value: string): boolean {
  return value.length > 0 && value.length <= 4096 && !/\s/.test(value) && !value.includes('\0');
}

/**
 * Turn a play response into absolute playlist URLs.
 * Prefer `key_fallback_url`: the primary playlist's key host is often blocked, and the fallback keys are reachable with the ticket alone.
 */
export function readHgdjPlayMedia(
  body: unknown,
  episodeId: string,
  origin: string,
): { videoUrl: string; fallbackUrls?: string[] } | null {
  const data = unwrapHgdjData(body);
  if (!data || String(data.id ?? '') !== episodeId || data.locked === true) return null;
  const routes = Array.isArray(data.media_routes) ? data.media_routes : [];
  const fallbackUrls = uniqueMediaUrls(
    routes.map(route =>
      route && typeof route === 'object' ? (route as { key_fallback_url?: unknown }).key_fallback_url : null,
    ),
    origin,
  );
  const directUrls = uniqueMediaUrls(
    [
      ...routes.map(route => (route && typeof route === 'object' ? (route as { url?: unknown }).url : null)),
      data.video_url,
    ],
    origin,
  );
  const urls = fallbackUrls.length > 0 ? fallbackUrls : directUrls;
  if (urls.length === 0) return null;
  return urls.length > 1 ? { videoUrl: urls[0], fallbackUrls: urls.slice(1) } : { videoUrl: urls[0] };
}

/** Read the drama title used in the download filename. */
export function readHgdjDramaTitle(body: unknown): string | null {
  const data = unwrapHgdjData(body);
  return data && typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
}

/** Headers the PC or mobile page sends on `/episodes/{id}/play`. */
export function hgdjPlayHeaders(token: string, deviceId: string, client: 'pc' | 'h5'): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'X-Device-Id': deviceId,
    'X-Client-Platform': 'h5',
    'X-Client-Surface': client === 'pc' ? 'desktop-pc' : 'mobile-h5',
    'Accept-Language': 'zh-CN',
  };
}

/** Numeric ids only, so the play path cannot be rewritten. */
function isHgdjMediaId(value: string): boolean {
  return /^[1-9]\d{0,18}$/.test(value);
}

/** The API sometimes returns `{code:0,data}` and sometimes the episode object itself. */
function unwrapHgdjData(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as { code?: unknown; data?: unknown };
  if (typeof record.code === 'number' || typeof record.code === 'string') {
    if (Number(record.code) !== 0 || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
      return null;
    }
    return record.data as Record<string, unknown>;
  }
  return record as Record<string, unknown>;
}

/** Resolve same-origin playlist paths and drop non-HTTPS or non-m3u8 values. */
function uniqueMediaUrls(values: unknown[], origin: string): string[] {
  const urls: string[] = [];
  for (const value of values) {
    const normalized = normalizeHgdjMediaUrl(value, origin);
    if (normalized && !urls.includes(normalized)) urls.push(normalized);
  }
  return urls;
}

/** Accept ticketed HTTP(S) playlists, including root-relative paths on the current front. */
function normalizeHgdjMediaUrl(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, origin);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    return /\.m3u8(?:$|[?#])/i.test(`${url.pathname}${url.search}`) ? url.href : null;
  } catch (error) {
    console.warn('[hgdj] media url parse failed', error);
    return null;
  }
}
