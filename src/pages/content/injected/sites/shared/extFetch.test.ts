import { afterEach, expect, it, vi } from 'vitest';
import { fetchTextPreferPage } from './extFetch';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('aborts a stalled page lookup instead of doubling the timeout in the worker', async () => {
  vi.useFakeTimers();
  const sendMessage = vi.fn();
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  let signal: AbortSignal | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit) => {
      signal = init.signal!;
      return new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error('aborted'))));
    }),
  );
  const request = fetchTextPreferPage('https://www.av01.media/api/video', undefined, { timeoutMs: 8000 });
  const rejected = expect(request).rejects.toThrow('Resource lookup timed out');
  await vi.advanceTimersByTimeAsync(8000);
  await rejected;
  expect(signal?.aborted).toBe(true);
  expect(sendMessage).not.toHaveBeenCalled();
});

it('bounds reading the response body as well as waiting for headers', async () => {
  vi.useFakeTimers();
  const sendMessage = vi.fn();
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => ({
      ok: true,
      text: () =>
        new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')))),
    })),
  );
  const request = fetchTextPreferPage('https://www.av01.media/api/video', undefined, { timeoutMs: 8000 });
  const rejected = expect(request).rejects.toThrow('Resource lookup timed out');
  await vi.advanceTimersByTimeAsync(8000);
  await rejected;
  expect(sendMessage).not.toHaveBeenCalled();
});

it('keeps the worker fallback for immediate page failures and passes its lookup deadline', async () => {
  const sendMessage = vi.fn().mockResolvedValue({ ok: true, text: 'playlist' });
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  await expect(fetchTextPreferPage('https://cdn.example/list.m3u8', undefined, { timeoutMs: 8000 })).resolves.toBe(
    'playlist',
  );
  expect(sendMessage).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'ext-fetch-text',
      url: 'https://cdn.example/list.m3u8',
      timeoutMs: 8000,
    }),
  );
});

it('clears a lookup timeout after a successful response', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => 'playlist' }));
  await expect(fetchTextPreferPage('https://www.av01.media/list.m3u8', undefined, { timeoutMs: 8000 })).resolves.toBe(
    'playlist',
  );
  expect(vi.getTimerCount()).toBe(0);
});
