/** Geo endpoint the AV01 player reads before requesting a manifest. */
export const AV01_GEO_URL = 'https://files.iw01.xyz/edge/geo.js?json';

/**
 * CDN API host from the player config (`apiUrlAlt`).
 * Signed playlists and `/hls` segments are served here.
 * `customers.iw01.xyz` no longer resolves, so cdn-access failed before any playlist was read.
 */
export const AV01_CDN_ORIGIN = 'https://rental168.streamcdn.net';

export type Av01Geo = {
  token_v2: string;
  expires: string;
  ip: string;
  comp?: boolean;
  dynamic_playlist?: boolean;
};

export type Av01VideoMeta = {
  id: string;
  dvdId: string;
  title: string;
  storageBase: string;
  hlsLayout: number;
  /** Player `forced_flow`. 3 means segments are served on the CDN websocket, not HTTP. */
  forcedFlow: number | null;
};

/**
 * Watch routes are `/{lang}/video/{id}/{slug}`. Listing pages have no id.
 */
export function parseAv01VideoId(pathname: string): string | null {
  return pathname.match(/\/video\/(\d+)(?:\/|$)/i)?.[1] || null;
}

/**
 * First 16 hex chars of SHA-256(`${storageBase}|${hlsLayout}`), matching the player `hb` query.
 */
export async function buildAv01Hb(storageBase: string, hlsLayout: number): Promise<string> {
  const bytes = new TextEncoder().encode(`${storageBase}|${hlsLayout}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

/** Read the fields the player uses to build the manifest URL, including a forced websocket flow. */
export function parseAv01VideoMeta(text: string): Av01VideoMeta | null {
  try {
    const data = JSON.parse(text) as {
      id?: number | string;
      dvd_id?: string;
      title?: string;
      storage_base?: string;
      hls_layout?: number;
      forced_flow?: number | null;
    };
    if (data?.id == null || !data.storage_base || data.hls_layout == null) return null;
    return {
      id: String(data.id),
      dvdId: data.dvd_id || '',
      title: data.title || '',
      storageBase: data.storage_base,
      hlsLayout: data.hls_layout,
      forcedFlow: typeof data.forced_flow === 'number' ? data.forced_flow : null,
    };
  } catch (error) {
    console.warn('[av01] video JSON parse failed', error);
    return null;
  }
}

/** Read token_v2 / ip / expires from the geo JSON the player caches. */
export function parseAv01Geo(text: string): Av01Geo | null {
  try {
    const data = JSON.parse(text) as Av01Geo;
    if (!data?.token_v2 || !data.ip || data.expires == null) return null;
    return data;
  } catch (error) {
    console.warn('[av01] geo JSON parse failed', error);
    return null;
  }
}

/** CDN access returns the access_token the HLS loader appends to every playlist request. */
export function parseAv01AccessToken(text: string): string | null {
  try {
    const data = JSON.parse(text) as { access_token?: string };
    return data?.access_token || null;
  } catch (error) {
    console.warn('[av01] cdn-access JSON parse failed', error);
    return null;
  }
}

/**
 * Mirror `getCDNAccess`: token, expiry, and IP, plus `comp=true` when geo says so.
 * `transport=wss` is required when the video's forced flow is the websocket player;
 * without it the CDN answers 403 `wss_required` and the watch page sniffs nothing.
 */
export function buildAv01CdnAccessUrl(videoId: string, geo: Av01Geo, transport?: string): string {
  const url = new URL(`/api/v1/videos/${videoId}/cdn-access`, AV01_CDN_ORIGIN);
  url.searchParams.set('token_v2', geo.token_v2);
  url.searchParams.set('expires', String(geo.expires));
  url.searchParams.set('ip', geo.ip);
  if (geo.comp) url.searchParams.set('comp', 'true');
  if (transport) url.searchParams.set('transport', transport);
  return url.href;
}

/** Same-origin master playlist the static player assigns to Vidstack. */
export function buildAv01MasterUrl(origin: string, videoId: string, hb: string): string {
  const url = new URL(`/api/v1/videos/${videoId}/manifest/master.m3u8`, origin);
  url.searchParams.set('hb', hb);
  return url.href;
}

/**
 * Signed media playlist used when the public master does not answer in time.
 * Some titles only advertise `gen-variant.m3u8`, and that master request stalls
 * past the lookup timeout while the CDN variant itself returns immediately.
 */
export function buildAv01GeneratedVariantUrl(videoId: string, hb: string, accessToken: string): string {
  const url = new URL(`/api/v1/videos/${videoId}/manifest/gen-variant.m3u8`, AV01_CDN_ORIGIN);
  url.searchParams.set('hb', hb);
  url.searchParams.set('ro', '0');
  url.searchParams.set('access_token', accessToken);
  return url.href;
}

/** Keep an existing query and add access_token when the variant line omitted it. */
export function appendAccessToken(url: string, accessToken: string): string {
  const next = new URL(url);
  if (!next.searchParams.has('access_token')) next.searchParams.set('access_token', accessToken);
  return next.href;
}

/**
 * The public master lives on AV01, but signed media playlists must use the CDN
 * API for downloads. The main site's variant endpoint can stall even when
 * geo.dynamic_playlist is false; that flag selects the page player's strategy,
 * not whether the CDN accepts a signed playlist. Keep third-party URLs intact.
 */
export function buildAv01DownloadUrl(url: string, accessToken: string): string {
  const parsed = new URL(url);
  const isAv01Manifest =
    parsed.protocol === 'https:' &&
    !parsed.username &&
    !parsed.password &&
    (parsed.hostname === 'av01.media' || parsed.hostname.endsWith('.av01.media')) &&
    /^\/api\/v1\/videos\/\d+\/manifest\/[^/]+\.m3u8$/i.test(parsed.pathname);
  return appendAccessToken(isAv01Manifest ? retargetOrigin(url, AV01_CDN_ORIGIN) : url, accessToken);
}

/** Point a manifest URL at another origin while keeping path and query. */
export function retargetOrigin(url: string, origin: string): string {
  const next = new URL(url);
  const target = new URL(origin);
  next.protocol = target.protocol;
  next.host = target.host;
  return next.href;
}
