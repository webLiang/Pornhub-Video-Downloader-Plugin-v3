import { afterEach, describe, expect, test, vi } from 'vitest';
import { DownloadSpeedTracker } from './formatDownloadSpeed';

describe('DownloadSpeedTracker', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('keeps the previous speed until 300ms have passed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const tracker = new DownloadSpeedTracker();

    expect(tracker.update('task', 1_000)).toBe('—');

    vi.setSystemTime(1_200);
    expect(tracker.update('task', 1_000 + 200 * 1024)).toBe('—');

    vi.setSystemTime(1_300);
    expect(tracker.update('task', 1_000 + 450 * 1024)).toBe('1.5 MB/s');

    vi.setSystemTime(1_500);
    expect(tracker.update('task', 1_000 + 900 * 1024)).toBe('1.5 MB/s');
  });

  test('recalculates once the next 300ms sample has more bytes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const tracker = new DownloadSpeedTracker();
    tracker.update('task', 1000);
    vi.setSystemTime(1_300);
    tracker.update('task', 1000 + 300 * 1024);

    vi.setSystemTime(1_600);
    expect(tracker.update('task', 1000 + 900 * 1024)).toBe('2.0 MB/s');
  });
});
