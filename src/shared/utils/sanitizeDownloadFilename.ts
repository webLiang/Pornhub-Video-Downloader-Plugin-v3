/**
 * Filename sanitization for chrome.downloads.download.
 *
 * Sanitizing the full "xxx.ts" string can strip the extension via trailing-dot trim or length cut.
 * Split stem by target extension, sanitize stem only, then re-append `.ts` / `.mp4`.
 *
 * Relative paths like "uploader/title" are supported: each segment is sanitized, `/` is kept
 * so Chrome saves under a subdirectory of the downloads folder.
 *
 * Illegal filenames fall back to blob UUID; stem must still replace illegal characters.
 */
const INVALID_WIN_CHARS = '<>:"/\\|?*';
const WINDOWS_RESERVED_NAME = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?$/iu;

/** Control chars and Windows-illegal filename chars (no \x00-\x1f regex to satisfy eslint no-control-regex) */
function stripIllegalFilenameChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)) {
      out += '_';
      continue;
    }
    if (code <= 0x1f || code === 0x7f) {
      out += '_';
      continue;
    }
    const ch = input[i];
    if (INVALID_WIN_CHARS.includes(ch)) {
      out += '_';
      continue;
    }
    out += ch;
  }
  return out;
}

const MAX_DOWNLOAD_FILENAME_LEN = 200;

/** Remove trailing spaces and periods that Windows does not allow in filenames. */
function trimTrailingFilenameCharacters(value: string): string {
  return value.replace(/[. ]+$/g, '').trimEnd();
}

/** Return a bounded fallback stem for an empty or unsafe input. */
function fallbackStem(maxStemLen: number): string {
  const limit = Math.max(1, Math.floor(maxStemLen));
  return 'video'.slice(0, limit) || '_';
}

/**
 * Sanitize filename stem only (no extension): illegal chars and trailing dots/spaces.
 */
export function sanitizeDownloadFilenameStem(stem: string, maxStemLen: number): string {
  const limit = Math.max(1, Math.floor(maxStemLen));
  let s = (stem || '').trim();
  if (!s) {
    return fallbackStem(limit);
  }
  s = stripIllegalFilenameChars(s);
  s = s.replace(/\s+/g, ' ').trim();
  s = trimTrailingFilenameCharacters(s);
  if (!s || s === '.' || s === '..') return fallbackStem(limit);

  s = s.slice(0, limit);
  s = trimTrailingFilenameCharacters(s);
  if (!s || s === '.' || s === '..') return fallbackStem(limit);

  // Re-check after truncation because a prefix such as `CON_xyz` may become `CON`.
  if (WINDOWS_RESERVED_NAME.test(s)) {
    s = `_${s}`.slice(0, limit);
    s = trimTrailingFilenameCharacters(s);
  }
  if (!s || s === '.' || s === '..' || WINDOWS_RESERVED_NAME.test(s)) return fallbackStem(limit);
  return s;
}

/**
 * Sanitize a single path segment (no `/`); drops empty / `.` / `..`.
 *
 * @param segment Path segment to sanitize.
 * @param maxLen Maximum length of the sanitized segment.
 * @returns A safe segment, or an empty string for traversal segments.
 */
function sanitizePathSegment(segment: string, maxLen: number): string {
  const trimmed = segment.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    return '';
  }
  const safe = sanitizeDownloadFilenameStem(trimmed, maxLen);
  return safe === 'video' && (segment === '.' || segment === '..') ? '' : safe;
}

/**
 * Strip target extension (case-insensitive), sanitize stem, force `.ext` suffix.
 * Preserves relative directory prefixes (e.g. "uploader/title" → "uploader/title.mp4").
 */
export function buildSanitizedDownloadFilenameWithExtension(fullFileName: string, ext: 'ts' | 'mp4' | 'webm'): string {
  const extLower = ext.toLowerCase();
  const suffix = `.${extLower}`;
  let raw = (fullFileName || '').trim().replace(/\\/g, '/');
  if (raw.toLowerCase().endsWith(suffix)) {
    raw = raw.slice(0, -suffix.length);
  }

  const parts = raw
    .split('/')
    .map(p => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return `video${suffix}`;
  }

  const maxStem = Math.max(1, MAX_DOWNLOAD_FILENAME_LEN - suffix.length);
  const baseStem = parts[parts.length - 1];
  const dirParts = parts
    .slice(0, -1)
    .map(p => sanitizePathSegment(p, maxStem))
    .filter(Boolean);
  const safeStem = sanitizeDownloadFilenameStem(baseStem, maxStem);
  const basename = `${safeStem}${suffix}`;
  return dirParts.length ? `${dirParts.join('/')}/${basename}` : basename;
}

