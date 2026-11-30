// @vitest-environment-options {"url":"https://upload18.to/player"}
import { expect, it, vi } from 'vitest';

it('relays only a supported media request and replies to the requesting document origin', async () => {
  const url = 'https://media.helvid.com/playlist';
  const open = vi.spyOn(XMLHttpRequest.prototype, 'open').mockImplementation(() => {});
  const send = vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(function (this: XMLHttpRequest) {
    expect(this.withCredentials).toBe(true);
    Object.defineProperties(this, {
      responseURL: { value: url },
      response: { value: Uint8Array.of(1, 2, 3).buffer },
      status: { value: 200 },
    });
    this.dispatchEvent(new ProgressEvent('load'));
  });
  const reply = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  const listeners = vi.spyOn(window, 'addEventListener');
  try {
    await import('./index');
    const request = (destination: string) => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: window.location.origin,
          data: { source: 'pornhub-vd-u18', type: 'fetch', id: 'test-request', url: destination },
        }),
      );
    };

    request('https://cdn.example/playlist');
    expect(open).not.toHaveBeenCalled();
    request(url);
    expect(open).toHaveBeenCalledWith('GET', url, true);
    await vi.waitFor(() => {
      expect(reply).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'test-request', ok: true, status: 200, data: 'AQID' }),
        'https://upload18.to',
      );
    });
  } finally {
    for (const [type, listener] of listeners.mock.calls) {
      if (type === 'message') window.removeEventListener(type, listener);
    }
    delete (window as Window & { __u18FetchBridge?: boolean }).__u18FetchBridge;
    open.mockRestore();
    send.mockRestore();
    reply.mockRestore();
    listeners.mockRestore();
  }
});
