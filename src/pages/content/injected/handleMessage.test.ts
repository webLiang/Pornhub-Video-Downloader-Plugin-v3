// @vitest-environment-options {"url":"https://www.njav.com/watch"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteGetUrls } from './sites/types';

const { getUrls, siteHandlers, site } = vi.hoisted(() => {
  const getUrls = vi.fn<SiteGetUrls>();
  return {
    getUrls,
    site: { curTopDomain: 'njav.com' },
    siteHandlers: {} as Record<string, { getUrls: typeof getUrls }>,
  };
});

vi.mock('./hostMapGetUrls', () => ({ default: siteHandlers }));
vi.mock('@src/shared/utils', () => site);

type RuntimeListener = Parameters<typeof chrome.runtime.onMessage.addListener>[0];
let addListener: ReturnType<typeof vi.fn<(listener: RuntimeListener) => void>>;

beforeEach(() => {
  vi.resetModules();
  getUrls.mockReset().mockResolvedValue([]);
  siteHandlers['njav.com'] = { getUrls };
  document.title = 'Video page';
  addListener = vi.fn<(listener: RuntimeListener) => void>();
  vi.stubGlobal('chrome', { runtime: { id: 'test-extension', onMessage: { addListener } } });
});

afterEach(() => {
  site.curTopDomain = 'njav.com';
  delete siteHandlers['huangguoai.com'];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('video resource messages', () => {
  const videos = [
    { quality: '720p', format: 'm3u8' as const, videoUrl: 'https://cdn.example/video.m3u8', title: 'Video' },
  ];

  it('returns resolved resources and the page title', async () => {
    getUrls.mockResolvedValue(videos);
    await import('./handleMessage');
    getUrls.mockClear();
    const sendResponse = vi.fn();
    const listener = addListener.mock.calls[0][0];
    expect(listener({ command: 'get_video_info' }, { id: 'test-extension' }, sendResponse)).toBe(true);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ pageTitle: 'Video page', videoInfos: videos }));
    expect(getUrls).toHaveBeenCalledWith({ forceRefresh: false });
  });

  it.each([true, false, undefined, 'true'])(
    'passes forceRefresh only when the message contains boolean true (%s)',
    async forceRefresh => {
      await import('./handleMessage');
      getUrls.mockClear();
      const sendResponse = vi.fn();
      addListener.mock.calls[0][0]({ command: 'get_video_info', forceRefresh }, { id: 'test-extension' }, sendResponse);
      await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledOnce());
      expect(getUrls).toHaveBeenCalledWith({ forceRefresh: forceRefresh === true });
    },
  );

  it.each(['huangguoai.com', 'njav.com'])(
    'only exposes the episode list on Huangguo watch pages (%s)',
    async domain => {
      site.curTopDomain = domain;
      siteHandlers[domain] = { getUrls };
      getUrls.mockResolvedValue(videos);
      history.replaceState(null, '', '/video/8248/ep-2/');
      document.body.innerHTML =
        '<script id="videoInitialData" type="application/json">{"id":"8248","title":"Drama","trackingEpisodes":{"1":{"episode":1},"2":{"episode":2}}}</script>';
      try {
        await import('./handleMessage');
        const reply = vi.fn();
        addListener.mock.calls[0][0]({ command: 'get_video_info' }, { id: 'test-extension' }, reply);
        await vi.waitFor(() => expect(reply).toHaveBeenCalledOnce());
        expect(reply.mock.calls[0][0].huangguoSeries).toEqual(
          domain === 'huangguoai.com' ? { id: '8248', currentEpisode: 2, episodes: [1, 2], title: 'Drama' } : undefined,
        );
      } finally {
        history.replaceState(null, '', '/watch');
        document.body.innerHTML = '';
      }
    },
  );

  it('reports a lookup rejection instead of leaving the message channel unanswered', async () => {
    await import('./handleMessage');
    getUrls.mockRejectedValueOnce(new Error('request timed out'));
    const sendResponse = vi.fn();
    expect(addListener.mock.calls[0][0]({ command: 'get_video_info' }, { id: 'test-extension' }, sendResponse)).toBe(
      true,
    );
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({
        pageTitle: 'Video page',
        videoInfos: [],
        error: 'resource-fetch-failed',
      }),
    );
  });

  it('handles failed preloading and allows a later popup request to retry', async () => {
    const failure = new Error('preload unavailable');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    getUrls.mockRejectedValueOnce(failure).mockResolvedValue(videos);
    await import('./handleMessage');
    await vi.waitFor(() => expect(warning).toHaveBeenCalledWith('[content] resource preload failed', failure));
    const sendResponse = vi.fn();
    addListener.mock.calls[0][0]({ command: 'get_video_info' }, { id: 'test-extension' }, sendResponse);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ pageTitle: 'Video page', videoInfos: videos }));
  });

  it('returns an empty result without an error on unsupported sites', async () => {
    delete siteHandlers['njav.com'];
    await import('./handleMessage');
    const sendResponse = vi.fn();
    addListener.mock.calls[0][0]({ command: 'get_video_info' }, { id: 'test-extension' }, sendResponse);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ pageTitle: 'Video page', videoInfos: [] }));
    expect(getUrls).not.toHaveBeenCalled();
  });

  it('ignores other senders and unrelated commands without opening a response channel', async () => {
    await import('./handleMessage');
    getUrls.mockClear();
    const sendResponse = vi.fn();
    const listener = addListener.mock.calls[0][0];
    expect(listener({ command: 'get_video_info' }, { id: 'other-extension' }, sendResponse)).toBe(false);
    expect(listener({ type: 'download-queue-snapshot' }, { id: 'test-extension' }, sendResponse)).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
    expect(getUrls).not.toHaveBeenCalled();
  });
});

it('fetches an AV01 playlist in the tab and rejects other URLs', async () => {
  await import('./handleMessage');
  let listener: RuntimeListener | undefined;
  for (const [candidate] of addListener.mock.calls) {
    const sendResponse = vi.fn();
    candidate(
      { type: 'av01-fetch-playlist', url: 'https://example.test/no.m3u8' },
      { id: 'test-extension' },
      sendResponse,
    );
    if (sendResponse.mock.calls.length) {
      listener = candidate;
      expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: 'unexpected playlist url' });
      break;
    }
  }
  expect(listener).toBeTypeOf('function');

  const playlist = '#EXTM3U\n#EXT-X-ENDLIST\n';
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(playlist, { status: 200 }));
  const okResponse = vi.fn();
  expect(
    listener?.(
      {
        type: 'av01-fetch-playlist',
        url: 'https://rental168.streamcdn.net/api/v1/videos/1/manifest/index.m3u8?access_token=tok',
      },
      { id: 'test-extension' },
      okResponse,
    ),
  ).toBe(true);
  await vi.waitFor(() => expect(okResponse).toHaveBeenCalledWith({ ok: true, status: 200, text: playlist }));
  fetchMock.mockRestore();
});

it('asks the page for an AV01 websocket segment and returns its bytes', async () => {
  await import('./handleMessage');
  const payload = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]).buffer;
  let request: { id?: string } | undefined;
  vi.spyOn(window, 'postMessage').mockImplementation(data => {
    request = data as { id?: string };
  });
  const sendResponse = vi.fn();
  const listener = addListener.mock.calls
    .map(([candidate]) => candidate)
    .find(candidate =>
      candidate(
        { type: 'av01-fetch-wss', url: 'https://cdn.example/init.mp4' },
        { id: 'test-extension' },
        sendResponse,
      ),
    );
  expect(listener).toBeTypeOf('function');
  expect(request?.id).toEqual(expect.any(String));
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin: location.origin,
      data: { source: 'pornhub-vd-av01-wss', type: 'result', id: request?.id, ok: true, bytes: payload },
    }),
  );
  const expected = btoa(String.fromCharCode(...new Uint8Array(payload)));
  await vi.waitFor(() => expect(sendResponse).toHaveBeenCalledWith({ ok: true, data: expected, error: undefined }));
});

it('accepts a response only from the player window that received the request', async () => {
  const player = document.createElement('iframe');
  player.src = 'https://player.upload18.to/video';
  document.body.append(player);
  const target = player.contentWindow!;
  const postMessage = vi.spyOn(target, 'postMessage').mockImplementation(() => {});
  try {
    await import('./handleMessage');
    const sendResponse = vi.fn();
    const request = { type: 'u18-fetch', url: 'https://helvid.com/playlist' };
    expect(addListener.mock.calls.some(([listener]) => listener(request, { id: 'test-extension' }, sendResponse))).toBe(
      true,
    );
    expect(postMessage).toHaveBeenCalledOnce();
    const [requestData, targetOrigin] = postMessage.mock.calls[0];
    expect(targetOrigin).toBe('https://player.upload18.to');
    const data = { source: 'pornhub-vd-u18', type: 'fetch-result', id: requestData.id, ok: true, data: 'AQID' };
    window.dispatchEvent(new MessageEvent('message', { source: window, origin: targetOrigin as string, data }));
    window.dispatchEvent(new MessageEvent('message', { source: target, origin: 'https://example.test', data }));
    await Promise.resolve();
    expect(sendResponse).not.toHaveBeenCalled();
    window.dispatchEvent(new MessageEvent('message', { source: target, origin: targetOrigin as string, data }));
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ ok: true, data: 'AQID' })),
    );
  } finally {
    postMessage.mockRestore();
    player.remove();
  }
});
