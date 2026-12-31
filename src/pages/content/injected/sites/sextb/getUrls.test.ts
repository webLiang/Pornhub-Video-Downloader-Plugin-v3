// @vitest-environment-options {"url":"https://sextb.net/miad-473-rm"}
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPageViaExtension } from '../shared/extFetch';
import { getSextbUrls } from './getUrls';

vi.mock('../shared/extFetch', () => ({ fetchPageViaExtension: vi.fn() }));

const fetchPage = vi.mocked(fetchPageViaExtension);
const player = 'https://f4splay.vip';
const cdn = 'https://cdn.f4splay.vip/u';
const embed = 'https://f4scdn.com/e/example';

/** Return the redirected player, its playback response and two HLS renditions. */
function queueF4(path: string, embedId = path) {
  fetchPage
    .mockResolvedValueOnce({
      url: player + '/e/' + embedId,
      text: '<div data-player data-state="ready" data-api="/api/play/1234-56ab"></div>',
    })
    .mockResolvedValueOnce({
      url: player + '/api/play/1234-56ab',
      text: JSON.stringify({ src: `${cdn}/${path}/playlist.txt`, url: '/v/abc' }),
    })
    .mockResolvedValueOnce({
      url: `${cdn}/${path}/playlist.m3u8`,
      text:
        '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=1280x720\n720p/index.m3u8\n' +
        '#EXT-X-STREAM-INF:BANDWIDTH=490000,RESOLUTION=640x360\n360p/index.m3u8\n',
    });
}

/** Render the selected episode and the separate active group toggle used on multi-part pages. */
function watch(label: string, src: string, id = '1') {
  document.title = 'MIAD-473-RM';
  document.body.innerHTML = `
    <div id="sextb-player">${src ? `<iframe src="${src}"></iframe>` : '<div class="loading-player"></div>'}</div>
    <div class="episode-list">
      ${label.includes('#') ? '<button class="btn-player-group-toggle episode active">F4 2</button>' : ''}
      <button class="btn-player ${label === 'VIP' ? 'vip' : 'episode'} active" data-id="${id}">${label}</button>
    </div>`;
}

describe('SexTB F4 watch pages', () => {
  afterEach(() => {
    document.body.replaceChildren();
    fetchPage.mockReset();
  });

  it('waits for the main iframe and uses the redirected player origin for HLS downloads', async () => {
    watch('F4', '');
    queueF4('example');
    const pending = getSextbUrls();
    await new Promise(resolve => setTimeout(resolve, 0));
    document.querySelector('#sextb-player')!.innerHTML = `<iframe src="${embed}"></iframe>`;
    const videos = await pending;
    expect(fetchPage.mock.calls.map(([url]) => url.split('?')[0])).toEqual([
      embed,
      player + '/api/play/1234-56ab',
      cdn + '/example/playlist.m3u8',
    ]);
    expect(new URL(fetchPage.mock.calls[1][0]).searchParams.get('w')).toBe('1');
    expect(fetchPage.mock.calls[2][1]).toMatchObject({ Origin: player, Referer: player + '/' });
    expect(videos).toMatchObject([
      {
        quality: 'F4 720p',
        format: 'm3u8',
        title: 'MIAD-473-RM',
        videoUrl: cdn + '/example/720p/index.m3u8',
        headers: { Origin: player, Referer: player + '/' },
      },
      { quality: 'F4 360p', videoUrl: cdn + '/example/360p/index.m3u8' },
    ]);
  });

  it('reuses results only for the current part and honors manual refresh', async () => {
    watch('F4 #A', embed + 'a');
    queueF4('examplea');
    const first = await getSextbUrls();
    expect(first[0]).toMatchObject({ quality: 'F4 #A 720p', title: expect.stringContaining('#A') });
    expect(await getSextbUrls()).toEqual(first);
    expect(fetchPage).toHaveBeenCalledTimes(3);

    watch('F4 #B', embed + 'b', '2');
    queueF4('exampleb');
    expect((await getSextbUrls())[0]).toMatchObject({
      quality: 'F4 #B 720p',
      videoUrl: cdn + '/exampleb/720p/index.m3u8',
    });
    queueF4('fresh', 'exampleb');
    expect((await getSextbUrls({ forceRefresh: true }))[0].videoUrl).toBe(cdn + '/fresh/720p/index.m3u8');
  });

  it('shares a pending player lookup and retries after a network failure', async () => {
    watch('F4', embed);
    fetchPage.mockRejectedValueOnce(new Error('timeout'));
    await expect(getSextbUrls()).rejects.toThrow('timeout');
    queueF4('retry');
    const [preload, popup] = await Promise.all([getSextbUrls(), getSextbUrls()]);
    expect(preload).toHaveLength(2);
    expect(popup).toEqual(preload);
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it('discards a response from the previous part even if it arrives last', async () => {
    watch('F4 #A', embed + 'a');
    let finish!: (page: { url: string; text: string }) => void;
    fetchPage.mockResolvedValueOnce({
      url: player + '/e/examplea',
      text: '<div data-player data-api="/api/play/abc"></div>',
    });
    fetchPage.mockImplementationOnce(() => new Promise(resolve => (finish = resolve)));
    const previous = getSextbUrls();
    await vi.waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    watch('F4 #B', embed + 'b');
    queueF4('exampleb');
    const current = await getSextbUrls();
    finish({ url: player + '/api/play/abc', text: JSON.stringify({ type: 'file', src: cdn + '/a.mp4' }) });
    expect(await previous).toEqual([]);
    expect(await getSextbUrls()).toEqual(current);
    expect(current[0].quality).toBe('F4 #B 720p');
  });

  it('rejects a non-playlist response and preserves a signed media URL on retry', async () => {
    watch('F4', embed);
    const url = cdn + '/video.m3u8?expires=123';
    for (const text of ['<html>Unavailable</html>', '#EXTM3U\n#EXTINF:5,\nseg.ts']) {
      fetchPage
        .mockResolvedValueOnce({ url: embed, text: '<div data-player data-api="/api/play/abc"></div>' })
        .mockResolvedValueOnce({ url: 'https://f4scdn.com/api/play/abc', text: JSON.stringify({ src: url }) })
        .mockResolvedValueOnce({ url, text });
    }
    expect(await getSextbUrls()).toEqual([]);
    expect(await getSextbUrls()).toMatchObject([{ videoUrl: url, format: 'm3u8', quality: 'F4' }]);
  });

  it.each(['listing', 'SW', 'VIP', 'F4'])('ignores unrelated frames on %s', async label => {
    if (label !== 'listing') watch(label, label === 'F4' ? 'https://f4scdn.com.invalid/e/example' : embed);
    document.body.insertAdjacentHTML('afterbegin', `<iframe class="ad" src="${embed}"></iframe>`);
    expect(await getSextbUrls()).toEqual([]);
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
