/** File-host player used by the `/vv/` iframe after `/jm/` redirects. */
export const UPLOAD18_PLAY_ORIGIN = 'https://upload18.to';

/** Watch pages are `/{lang}/xvideos/{code}`. Category and home routes are not. */
export function isNjavWatchPath(pathname: string): boolean {
  return /\/xvideos\/[^/]+\/?$/i.test(pathname);
}

/**
 * Numeric id from the Vue mount: `Video({id: '19758'})`, with the inline `let id = "..."` fallback.
 */
export function parseNjavVideoId(html: string): string | null {
  return (
    html.match(/Video\(\{\s*id:\s*['"](\d+)['"]/)?.[1] || html.match(/\blet\s+id\s*=\s*['"](\d+)['"]/)?.[1] || null
  );
}

/**
 * `/api/v/{id}/videos` without a cache-busting `r` query returns 404.
 * The page player always sends `r`.
 */
export function buildNjavVideoListUrl(origin: string, id: string): string {
  const url = new URL(`/api/v/${id}/videos`, origin);
  url.searchParams.set('r', String(Math.random()));
  return url.href;
}

/** Player paths from `/api/v/{id}/videos` (`data[].url`, often `/vv/{code}`). */
export function parseNjavPlayerPaths(text: string): string[] {
  try {
    const data = JSON.parse(text) as { data?: Array<{ url?: string }> };
    const rows = Array.isArray(data?.data) ? data.data : [];
    return rows.flatMap(row => (typeof row?.url === 'string' && row.url.trim() ? [row.url.trim()] : []));
  } catch (error) {
    console.warn('[njav] video list JSON parse failed', error);
    return [];
  }
}

/**
 * Map a `/vv/{code}` player path to the upload18 watch page.
 * That page embeds `window.PLAYER_CONFIG.m3u8`; the URL itself has no `.m3u8` suffix.
 */
export function upload18PlayUrlFromPlayerPath(playerPath: string): string | null {
  let pathname = playerPath;
  try {
    pathname = new URL(playerPath, 'https://www.njav.com').pathname;
  } catch (error) {
    console.warn('[njav] player path is not a URL', error);
    return null;
  }
  const code = pathname.match(/\/vv\/([^/]+)\/?$/)?.[1];
  if (!code) return null;
  return `${UPLOAD18_PLAY_ORIGIN}/play/index/${encodeURIComponent(code)}`;
}

/** Read the signed playlist from `window.PLAYER_CONFIG = {...};`. */
export function parseUpload18PlaylistUrl(html: string): string | null {
  const marker = html.indexOf('window.PLAYER_CONFIG');
  if (marker < 0) return null;
  const brace = html.indexOf('{', marker);
  if (brace < 0) return null;
  const json = readJsonObject(html, brace);
  if (!json) return null;
  try {
    const config = JSON.parse(json) as { m3u8?: string };
    if (typeof config.m3u8 === 'string' && /^https?:\/\//i.test(config.m3u8)) return config.m3u8;
  } catch (error) {
    console.warn('[njav] PLAYER_CONFIG parse failed', error);
  }
  return null;
}

/** Slice one JSON object starting at an opening brace, respecting strings. */
function readJsonObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** Inner player path hardcoded by the `/vv/` click handler (`/jm/{token}`). */
export function extractNjavJmPath(html: string): string | null {
  const normalized = html.replace(/\\\//g, '/');
  return normalized.match(/\/jm\/[A-Za-z0-9+/=]+/)?.[0] || null;
}

/** Iframe the Vue player appends under `#player` after the API returns. */
export function readNjavPlayerFrameSrc(doc: Document = document): string | null {
  const src = doc.querySelector('#player iframe')?.getAttribute('src')?.trim() || '';
  if (!src || src === 'about:blank') return null;
  return src;
}

/** Absolute http(s) m3u8 URLs embedded in player HTML. */
export function extractM3u8Urls(html: string): string[] {
  const normalized = html.replace(/\\\//g, '/').replace(/\\u0026/gi, '&');
  const found = normalized.match(/https?:\/\/[^\s"'<>\\]+\.m3u8[^\s"'<>\\]*/gi) || [];
  return [...new Set(found)];
}
