/** MissAV HLS CDN used by packed player config (yt-dlp / miyuki). Older videos still use the apex host. */
export const SURRIT_CDN_ORIGIN = 'https://surrit.com';

const PACKED_SURRIT_UUID_RE = /m3u8\|([a-f0-9|]+)\|com\|surrit\|https\|video/i;
/** Apex or subdomain, for example https://c.surrit.com/{uuid}/playlist.m3u8 */
const SURRIT_PLAYLIST_RE =
  /https?:\/\/(?:[a-z0-9-]+\.)?surrit\.com\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/playlist\.m3u8/i;
const UUID_RE = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i;
const PACKED_QUALITY_RE = /(\d{3,4})p/gi;
/**
 * Dean Edwards packer call embedded in the watch page.
 * The payload quotes are escaped (`\'`), so the capture stops at the real closing quote before the radix.
 */
const PACKER_CALL_RE =
  /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([^']*surrit[^']*)'\.split\('\|'\)/i;
const PACKED_ASSIGN_SOURCE = String.raw`\b(source\d*)\s*=\s*['"](https?:\/\/[^'"]+)['"]`;

/**
 * Join reversed packed hex fragments into a UUID (miyuki MATCH_UUID_PATTERN).
 * "2bed68c3749a|81e6|4a6a|e051|5163478c" → "5163478c-e051-4a6a-81e6-2bed68c3749a"
 */
export function uuidFromPackedHexParts(packedHex: string): string | null {
  const parts = packedHex
    .split('|')
    .map(part => part.trim().toLowerCase())
    .filter(part => /^[a-f0-9]+$/.test(part));
  if (parts.length < 5) return null;
  const uuid = parts.reverse().join('-');
  return UUID_RE.test(uuid) ? uuid : null;
}

type PackedSurritAssignment = {
  name: string;
  url: string;
};

/**
 * Turn one packer argument back into source text.
 * Empty dictionary slots fall back to their base-36 index. Recent pages hide the
 * CDN subdomain that way: the slot for `c` is blank, so the host is `c.surrit.com`.
 * The old apex host `surrit.com` now answers UserDisable for those objects.
 */
export function unpackMissavPacker(payload: string, radix: number, count: number, keywords: string[]): string {
  const dict: Record<string, string> = {};
  let remaining = count;
  while (remaining > 0) {
    remaining -= 1;
    const token = remaining.toString(radix);
    const word = keywords[remaining];
    dict[token] = word ? word : token;
  }
  const source = payload.replace(/\\(.)/g, (_, ch: string) => {
    if (ch === 'n') return '\n';
    if (ch === 'r') return '\r';
    if (ch === 't') return '\t';
    return ch;
  });
  return source.replace(/\b\w+\b/g, word => (Object.prototype.hasOwnProperty.call(dict, word) ? dict[word] : word));
}

/** Assignments produced by the watch-page packer (`source`, `source1280`, ...). */
export function extractPackedSurritAssignments(html: string): PackedSurritAssignment[] {
  const call = html.match(PACKER_CALL_RE);
  if (!call) return [];
  const radix = Number(call[2]);
  const count = Number(call[3]);
  if (!Number.isFinite(radix) || radix < 2 || !Number.isFinite(count) || count < 1) return [];
  const unpacked = unpackMissavPacker(call[1], radix, count, call[4].split('|'));
  const assignments: PackedSurritAssignment[] = [];
  for (const match of unpacked.matchAll(new RegExp(PACKED_ASSIGN_SOURCE, 'g'))) {
    assignments.push({ name: match[1], url: match[2] });
  }
  return assignments;
}

/**
 * Reconstruct the playlist URL from packed Dean Edwards JS.
 * Prefers the URL the player actually assigns, including a subdomain such as c.surrit.com.
 */
export function extractSurritPlaylistFromPackedHtml(html: string): string | null {
  const direct = html.match(SURRIT_PLAYLIST_RE);
  if (direct?.[0]) return direct[0];

  const assigned = extractPackedSurritAssignments(html);
  const master = assigned.find(item => /\/playlist\.m3u8(?:[?#]|$)/i.test(item.url) || item.name === 'source');
  if (master?.url) return master.url;

  const packed = html.match(PACKED_SURRIT_UUID_RE);
  if (packed?.[1]) {
    const uuid = uuidFromPackedHexParts(packed[1]);
    if (uuid) return `${SURRIT_CDN_ORIGIN}/${uuid}/playlist.m3u8`;
  }

  // yt-dlp-plugin-missav: m3u8|{parts}|playlist|source
  const pipeBlock = html.split('m3u8|')[1]?.split('|playlist|source')[0];
  if (pipeBlock) {
    const uuid = uuidFromPackedHexParts(pipeBlock.split('|com|')[0] || pipeBlock);
    if (uuid) return `${SURRIT_CDN_ORIGIN}/${uuid}/playlist.m3u8`;
  }

  return null;
}

/**
 * Quality labels embedded next to the packed source list (1080p, 720p, ...).
 * Used only when the master playlist cannot be fetched.
 */
export function extractPackedQualityLabels(html: string): string[] {
  const block = html.split('m3u8|')[1]?.split('|playlist|source')[0] || html;
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const match of block.matchAll(PACKED_QUALITY_RE)) {
    const label = `${match[1]}p`;
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}

/**
 * Media playlists named beside `source` in the packer.
 * Recent pages point source1280 at the rendition that exists, which may not be 1080p.
 */
export function extractPackedSurritMediaUrls(html: string): { quality: string; url: string }[] {
  const seen = new Set<string>();
  const items: { quality: string; url: string }[] = [];
  for (const assignment of extractPackedSurritAssignments(html)) {
    if (/\/playlist\.m3u8(?:[?#]|$)/i.test(assignment.url)) continue;
    if (seen.has(assignment.url)) continue;
    seen.add(assignment.url);
    items.push({ quality: qualityFromSurritMediaUrl(assignment.url, assignment.name), url: assignment.url });
  }
  return items;
}

/** Origin of a surrit playlist, so quality fallbacks stay on the same subdomain. */
export function surritOriginFromPlaylistUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'surrit.com' || parsed.hostname.endsWith('.surrit.com')) return parsed.origin;
  } catch {
    // Keep the historical apex host when the playlist URL cannot be parsed.
  }
  return SURRIT_CDN_ORIGIN;
}

/** Quality folder in a surrit media playlist path (`/720p/video.m3u8` → `720p`). */
function qualityFromSurritMediaUrl(url: string, fallback: string): string {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const folder = parts[parts.length - 2] || '';
    if (/^\d{3,4}p$/i.test(folder)) return folder.toLowerCase();
  } catch {
    // Use the packer variable name when the URL is not absolute.
  }
  return fallback;
}

/**
 * Build per-quality media playlist URLs from a known UUID when master fetch fails.
 * `origin` keeps recent videos on the subdomain the packer selected.
 */
export function buildSurritQualityUrls(
  uuid: string,
  qualities: string[],
  origin: string = SURRIT_CDN_ORIGIN,
): string[] {
  const base = origin.replace(/\/$/, '');
  return qualities.map(q => `${base}/${uuid}/${q}/video.m3u8`);
}

/** Strip UUID from a surrit playlist URL. */
export function uuidFromSurritPlaylistUrl(url: string): string | null {
  const match = url.match(SURRIT_PLAYLIST_RE);
  return match?.[1]?.toLowerCase() || null;
}
