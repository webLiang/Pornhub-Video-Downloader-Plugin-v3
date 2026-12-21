/**
 * Build an exact ASCII DNR URL filter for a media request.
 *
 * @param url Media URL to normalize and escape.
 * @returns An escaped filter, or null when the URL cannot be represented safely.
 */
export function buildDnrUrlFilter(url: string): string | null {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    const normalized = parsed.href;
    if (!Array.from(normalized).every(character => character.charCodeAt(0) <= 0x7f) || normalized.length > 2048) return null;
    const escaped = normalized.replace(/[\\*|^]/g, '\\$&');
    if (escaped.length > 2048) return null;
    return escaped;
  } catch {
    return null;
  }
}
