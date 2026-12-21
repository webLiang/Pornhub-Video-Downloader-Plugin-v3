import { describe, expect, it } from 'vitest';
import { buildSanitizedDownloadFilenameWithExtension, sanitizeDownloadFilenameStem } from './sanitizeDownloadFilename';

describe('sanitizeDownloadFilename', () => {
  it('prefixes Windows reserved names', () => {
    expect(sanitizeDownloadFilenameStem('CON.txt', 80)).toBe('_CON.txt');
    expect(buildSanitizedDownloadFilenameWithExtension('Uploader/CON', 'mp4')).toBe('Uploader/_CON.mp4');
  });

  it('replaces bidi controls and preserves the extension', () => {
    expect(buildSanitizedDownloadFilenameWithExtension('title\u202e', 'mp4')).toBe('title_.mp4');
    expect(buildSanitizedDownloadFilenameWithExtension('title.mp4', 'mp4')).toBe('title.mp4');
  });

  it('drops traversal path segments', () => {
    expect(buildSanitizedDownloadFilenameWithExtension('../title', 'mp4')).toBe('title.mp4');
    expect(buildSanitizedDownloadFilenameWithExtension('Uploader/../title', 'mp4')).toBe('Uploader/title.mp4');
  });

  it('rechecks the reserved name after truncation', () => {
    expect(sanitizeDownloadFilenameStem('CON_xyz', 3)).toBe('_CO');
    expect(sanitizeDownloadFilenameStem('abc.', 3)).toBe('abc');
  });
});
