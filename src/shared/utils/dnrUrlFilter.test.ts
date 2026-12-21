import { describe, expect, it } from 'vitest';
import { buildDnrUrlFilter } from './dnrUrlFilter';

describe('buildDnrUrlFilter', () => {
  it('escapes DNR pattern characters for an exact URL match', () => {
    expect(buildDnrUrlFilter('https://cdn.example/video.mp4?token=a*b|c^d')).toBe(
      'https://cdn.example/video.mp4?token=a\\*b\\|c\\^d',
    );
  });

  it('normalizes international URLs to their ASCII URL form', () => {
    expect(buildDnrUrlFilter('https://例子.test/视频.mp4')).toBe('https://xn--fsqu00a.test/%E8%A7%86%E9%A2%91.mp4');
  });

  it('returns null for malformed or oversized URLs', () => {
    expect(buildDnrUrlFilter('not a URL')).toBeNull();
    expect(buildDnrUrlFilter(`https://cdn.example/${'a'.repeat(2048)}`)).toBeNull();
  });

  it('rejects URLs that exceed the limit after escaping DNR pattern characters', () => {
    const url = `https://cdn.example/${'a'.repeat(2030)}*`;
    expect(buildDnrUrlFilter(url)).toBeNull();
  });
});
