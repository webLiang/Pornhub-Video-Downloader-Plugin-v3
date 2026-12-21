/** Max length for the whole subdir string to stay under Windows MAX_PATH when combined with a filename. */
const MAX_SUBDIR_LEN = 200;

/**
 * Sanitize a user-entered download subdirectory:
 * - Normalize backslashes to forward slashes
 * - Strip ASCII controls and Windows-illegal chars `: * ? " < > |`
 * - Drop empty / `.` / `..` segments so the path cannot escape the downloads folder
 * - Truncate to MAX_SUBDIR_LEN on a `/` boundary when possible
 */
export function sanitizeDownloadSubdir(input: string): string {
  if (!input) return '';
  const ILLEGAL = ':*?"<>|';
  let normalized = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = input.charCodeAt(i);
    if (ch === '\\') {
      normalized += '/';
      continue;
    }
    // eslint(no-control-regex): strip controls by charCode instead of a control-char regex
    if (code <= 0x1f || code === 0x7f || ILLEGAL.includes(ch)) {
      continue;
    }
    normalized += ch;
  }
  const cleaned = normalized
    .split('/')
    .map(s => s.trim())
    .filter(s => s && s !== '.' && s !== '..')
    .join('/');
  if (cleaned.length <= MAX_SUBDIR_LEN) return cleaned;
  const truncated = cleaned.slice(0, MAX_SUBDIR_LEN);
  const lastSlash = truncated.lastIndexOf('/');
  return lastSlash > 0 ? truncated.slice(0, lastSlash) : truncated;
}
