import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Retry a query or assertion until it stops throwing.
 * @testing-library/preact re-exports waitFor, but eslint cannot see that export.
 */
async function waitFor<T>(assertion: () => T | Promise<T>): Promise<T> {
  const deadline = Date.now() + 1000;
  let lastError: unknown;
  while (Date.now() <= deadline) {
    try {
      return await assertion();
    } catch (error) {
      lastError = error;
      await new Promise(resolve => {
        setTimeout(resolve, 15);
      });
    }
  }
  throw lastError;
}

const fixture = vi.hoisted(() => {
  const task = {
    id: 'task-1',
    url: 'https://media.example.test/video.m3u8',
    pageUrl: 'https://example.test/watch',
    fileName: 'Test video',
    format: 'm3u8',
    status: 'paused',
    retriesExhausted: true,
    createdAt: 1,
    progress: 99,
    finishNum: 99,
    targetSegment: 100,
    errorNum: 1,
  };
  const settings = { downloadSubdir: '', useChannelFolder: true, maxMissingPercent: 10, maxActiveTasks: 6 };
  const subscribe = () => () => {};
  return {
    videoInfos: [] as Array<{ videoUrl: string; quality: string; format: 'm3u8'; title: string }>,
    settingsValue: settings,
    queue: { get: vi.fn(async () => ({ tasks: [task] })), getSnapshot: () => ({ tasks: [task] }), subscribe },
    history: { get: async () => ({ records: [] }), getSnapshot: () => ({ records: [] }), subscribe },
    settings: {
      get: async () => settings,
      getSnapshot: () => settings,
      subscribe,
      setDownloadSubdir: vi.fn(async (value: string) => {
        settings.downloadSubdir = value;
        return value;
      }),
      setMaxMissingPercent: vi.fn(async (value: number) => {
        settings.maxMissingPercent = value;
        return value;
      }),
      setMaxActiveTasks: vi.fn(async (value: number) => {
        const next = Math.min(6, Math.max(1, Math.round(value)));
        settings.maxActiveTasks = next;
        return next;
      }),
    },
    sendMessage: vi.fn(async (): Promise<{ success: boolean; added?: number; error?: string }> => ({ success: true })),
    tabMessage: vi.fn(),
  };
});

vi.mock('@src/shared/storages/downloadQueueStorage', () => ({ default: fixture.queue }));
vi.mock('@src/shared/storages/downloadHistoryStorage', () => ({ default: fixture.history }));
vi.mock('@src/shared/storages/downloadSettingsStorage', () => ({
  default: fixture.settings,
  isUseChannelFolderEnabled: () => true,
  getMaxMissingPercent: (settings: { maxMissingPercent: number }) => settings.maxMissingPercent,
  getMaxActiveTasks: (settings?: { maxActiveTasks?: number }) => {
    const value = settings?.maxActiveTasks;
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(6, Math.max(1, Math.round(value))) : 6;
  },
  sanitizeDownloadSubdir: (value: string) => value,
}));

beforeEach(() => {
  fixture.videoInfos = [];
  Object.assign(fixture.settingsValue, {
    downloadSubdir: '',
    useChannelFolder: true,
    maxMissingPercent: 10,
    maxActiveTasks: 6,
  });
  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '1.6.2' }),
      sendMessage: fixture.sendMessage,
      onMessage: { addListener() {}, removeListener() {} },
    },
    tabs: {
      query: (_query: unknown, callback: (tabs: unknown[]) => void) =>
        callback([{ id: 1, title: 'Test video', url: 'https://example.test/watch' }]),
      sendMessage: fixture.tabMessage,
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ version: '1.6.1' }) })),
  );
  fixture.sendMessage.mockReset().mockResolvedValue({ success: true });
  fixture.tabMessage
    .mockReset()
    .mockImplementation((_id: number, _message: unknown, callback: (data: unknown) => void) =>
      callback({ videoInfos: fixture.videoInfos }),
    );
  fixture.settings.setDownloadSubdir.mockClear();
  fixture.settings.setMaxMissingPercent.mockClear();
  fixture.settings.setMaxActiveTasks.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('popup recovery integration', () => {
  it('sends the partial save request and reports a rejected export without claiming success', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.sendMessage.mockResolvedValueOnce({ success: false, error: 'Disk unavailable' });
    const view = render(<Popup />);
    await waitFor(() => view.getByRole('button', { name: 'Save downloaded part' }));
    fireEvent.click(view.getByRole('button', { name: 'Save downloaded part' }));
    await waitFor(() =>
      expect(fixture.sendMessage).toHaveBeenCalledWith({ type: 'download-queue-save-partial', taskId: 'task-1' }),
    );
    await waitFor(() => view.getByText('Save failed: Disk unavailable'));
    expect(view.queryByText('Saving the downloaded part')).toBeNull();
  });

  it('persists strict tolerance and only shows release notices for upgrades', async () => {
    const { default: Popup } = await import('./Popup');
    const view = render(<Popup />);
    const settingsButton = view.getByRole('button', { name: 'Download settings' });
    expect(settingsButton.getAttribute('aria-expanded')).toBe('false');
    expect(view.queryByRole('combobox', { name: 'Allowed missing segments' })).toBeNull();
    expect(view.queryByRole('textbox', { name: 'Download subdirectory' })).toBeNull();
    fireEvent.click(settingsButton);
    const select = await waitFor(() => view.getByRole('combobox', { name: 'Allowed missing segments' }));
    fireEvent.change(select, { target: { value: '0' } });
    await waitFor(() => expect(fixture.settings.setMaxMissingPercent).toHaveBeenCalledWith(0));
    fireEvent.change(view.getByRole('combobox', { name: 'Simultaneous downloads' }), { target: { value: '1' } });
    await waitFor(() => expect(fixture.settings.setMaxActiveTasks).toHaveBeenCalledWith(1));
    expect(view.getByText('Up to 1 at once')).toBeTruthy();
    expect(view.queryByText('New version 1.6.1')).toBeNull();
  });

  it('keeps the saved directory visible in the collapsed summary and restores it when reopened', async () => {
    const { default: Popup } = await import('./Popup');
    const view = render(<Popup />);
    const settingsButton = view.getByRole('button', { name: 'Download settings' });
    fireEvent.click(settingsButton);
    const directory = await waitFor(() => view.getByRole('textbox', { name: 'Download subdirectory' }));
    fireEvent.input(directory, { target: { value: 'Travel/2026' } });
    fireEvent.blur(directory);
    await waitFor(() => expect(fixture.settings.setDownloadSubdir).toHaveBeenCalledWith('Travel/2026'));
    fireEvent.click(settingsButton);
    expect(settingsButton.getAttribute('aria-expanded')).toBe('false');
    expect(settingsButton.textContent).toContain('Travel/2026');
    expect(view.queryByRole('textbox', { name: 'Download subdirectory' })).toBeNull();
    fireEvent.click(settingsButton);
    expect((view.getByRole('textbox', { name: 'Download subdirectory' }) as HTMLInputElement).value).toBe(
      'Travel/2026',
    );
  });

  it.each(['blur', 'Enter'] as const)(
    'saves the latest directory draft on immediate %s before rerender',
    async submit => {
      fixture.settingsValue.downloadSubdir = 'myvideos';
      const { default: Popup } = await import('./Popup');
      const view = render(<Popup />);
      fireEvent.click(view.getByRole('button', { name: 'Download settings' }));
      const directory = view.getByRole('textbox', { name: 'Download subdirectory' }) as HTMLInputElement;
      await waitFor(() => expect(directory.value).toBe('myvideos'));
      act(() => directory.focus());
      act(() => {
        fireEvent.input(directory, { target: { value: 'Archive/Travel' } });
        if (submit === 'Enter') fireEvent.keyDown(directory, { key: 'Enter' });
        else fireEvent.blur(directory);
      });
      await waitFor(() => expect(fixture.settings.setDownloadSubdir).toHaveBeenLastCalledWith('Archive/Travel'));
      expect(fixture.settings.setDownloadSubdir).not.toHaveBeenCalledWith('myvideos');
      fireEvent.change(view.getByRole('combobox', { name: 'Allowed missing segments' }), { target: { value: '5' } });
      await waitFor(() => expect(fixture.settings.setMaxMissingPercent).toHaveBeenCalledWith(5));
      expect(directory.value).toBe('Archive/Travel');
      expect(fixture.settingsValue.downloadSubdir).toBe('Archive/Travel');
    },
  );

  it('commits a normalized filename with Enter and uses it for the chosen quality', async () => {
    fixture.videoInfos = [
      {
        videoUrl: 'https://media.example.test/720/video.m3u8',
        quality: '720p',
        format: 'm3u8',
        title: 'Test video',
      },
    ];
    const { default: Popup } = await import('./Popup');
    const view = render(<Popup />);
    const fileName = await waitFor(() => view.getByRole('textbox', { name: 'Filename (optional)' }));
    // JSDOM does not implement scrolling; the popup scroll target still exists in this integration fixture.
    view.container.querySelector('.m3u8-download-section')!.scrollIntoView = vi.fn();
    act(() => fileName.focus());
    fileName.innerText = '  My: film?   ';
    fireEvent.keyDown(fileName, { key: 'Enter' });
    await waitFor(() => expect(fileName.innerText).toBe('My_ film_'));
    expect(document.activeElement).not.toBe(fileName);
    fireEvent.click(view.getByRole('button', { name: 'Download 720p' }));
    await waitFor(() =>
      expect(fixture.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'download-queue-enqueue',
          url: 'https://media.example.test/720/video.m3u8',
          fileName: 'My_ film_',
          format: 'm3u8',
          quality: '720p',
          pageUrl: 'https://example.test/watch',
        }),
      ),
    );
  });
});

describe('Huangguo series downloads', () => {
  const pageUrl = 'https://huangguoai.com/video/17366/ep-2/';
  const series = { id: '17366', title: 'Test series', episodes: [1, 2, 3], currentEpisode: 2 };
  const video = {
    videoUrl: 'https://cdn.example.test/2.m3u8?auth_key=fresh',
    title: 'Test series 第02集',
    quality: 'default',
    format: 'm3u8' as const,
  };

  beforeEach(() => {
    chrome.tabs.query = ((_query: unknown, callback: (tabs: unknown[]) => void) =>
      callback([{ id: 1, title: video.title, url: pageUrl }])) as typeof chrome.tabs.query;
    fixture.tabMessage.mockImplementationOnce((_id, _message, callback) =>
      callback({ videoInfos: [video], huangguoSeries: series }),
    );
  });

  it('commits the directory, sends one batch without signed URLs and reports how many were added', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.settingsValue.downloadSubdir = 'Shows';
    let respond!: (result: { success: boolean; added: number }) => void;
    fixture.sendMessage.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          respond = resolve;
        }),
    );
    const view = render(<Popup />);
    view.container.querySelector('.m3u8-download-section')!.scrollIntoView = vi.fn();
    const button = await waitFor(() => view.getByRole('button', { name: 'Download full series (3 episodes)' }));
    fireEvent.click(button);
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.textContent).toBe('Adding episodes…');
    fireEvent.click(button);
    await waitFor(() => expect(fixture.sendMessage).toHaveBeenCalledTimes(1));
    expect(fixture.settings.setDownloadSubdir).toHaveBeenCalledWith('Shows');
    expect(fixture.sendMessage).toHaveBeenCalledWith({ type: 'download-queue-enqueue-huangguo', pageUrl, series });
    await act(async () => respond({ success: true, added: 2 }));
    expect(view.getByText('Added 2 of 3 episodes to the queue')).toBeTruthy();
    expect(button.hasAttribute('disabled')).toBe(false);
  });

  it('can retry a failed batch and distinguishes an already queued series', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.sendMessage
      .mockResolvedValueOnce({ success: false, error: 'Storage full' })
      .mockResolvedValueOnce({ success: true, added: 0 });
    const view = render(<Popup />);
    view.container.querySelector('.m3u8-download-section')!.scrollIntoView = vi.fn();
    const button = await waitFor(() => view.getByRole('button', { name: /Download full series/ }));
    fireEvent.click(button);
    await waitFor(() => view.getByText('Failed to enqueue: Storage full'));
    fireEvent.click(button);
    await waitFor(() => view.getByText('All episodes are already in the queue'));
    expect(fixture.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('keeps the current episode downloadable separately and drops stale metadata after a rescan', async () => {
    const { default: Popup } = await import('./Popup');
    const view = render(<Popup />);
    view.container.querySelector('.m3u8-download-section')!.scrollIntoView = vi.fn();
    fireEvent.click(await waitFor(() => view.getByRole('button', { name: 'Download default' })));
    await waitFor(() =>
      expect(fixture.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'download-queue-enqueue',
          fileName: video.title,
          url: video.videoUrl,
          huangguoEpisode: { id: '17366', episode: 2 },
        }),
      ),
    );
    fixture.videoInfos = [video];
    fireEvent.click(view.getByRole('button', { name: 'Rescan' }));
    expect(view.queryByRole('button', { name: /Download full series/ })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Download default' }));
    await waitFor(() => expect(fixture.sendMessage).toHaveBeenCalledTimes(2));
    expect(fixture.sendMessage).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ huangguoEpisode: expect.anything() }),
    );
  });

  it('disables single download while the same episode is waiting for its signed URL', async () => {
    const { default: Popup } = await import('./Popup');
    const pending = {
      ...fixture.queue.getSnapshot().tasks[0],
      huangguoEpisode: { id: '17366', episode: 2 },
      url: '',
      status: 'queued',
    };
    fixture.queue.get.mockResolvedValueOnce({ tasks: [pending] });
    const view = render(<Popup />);
    await waitFor(() =>
      expect(view.getByRole('button', { name: /Queued.*default/ }).hasAttribute('disabled')).toBe(true),
    );
  });
});

describe('popup resource discovery', () => {
  const video = {
    videoUrl: 'https://media.example.test/live.m3u8',
    quality: '720p',
    format: 'm3u8' as const,
    title: 'Test video',
  };

  it('shows a delayed skeleton instead of an empty result while the resource request is pending', async () => {
    const { default: Popup } = await import('./Popup');
    vi.useFakeTimers();
    let respond!: (data: unknown) => void;
    fixture.tabMessage.mockImplementation((_id, _message, callback) => {
      respond = callback;
    });
    const view = render(<Popup />);
    expect(view.queryByText('No video resources found')).toBeNull();
    expect(view.container.querySelector('.resource-empty')).toBeNull();
    expect(view.container.querySelector('.resource-skeleton')).toBeNull();
    expect(view.container.querySelector('.resource-discovery')?.getAttribute('aria-busy')).toBe('true');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(view.getByText('Reading video resources…')).toBeTruthy();
    expect(view.container.querySelectorAll('.resource-skeleton .video-resource')).toHaveLength(2);
    expect(view.getByRole('button', { name: 'Save downloaded part' })).toBeTruthy();
    await act(async () => {
      respond({ videoInfos: [video] });
    });
    expect(view.queryByRole('button', { name: 'Download 720p' })).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(view.getByRole('button', { name: 'Download 720p' })).toBeTruthy();
    expect(view.container.querySelector('.resource-skeleton')).toBeNull();
    expect(view.container.querySelector('.resource-discovery')?.getAttribute('aria-busy')).toBe('false');
  });

  it('skips the skeleton for a fast response and offers an explicit refresh after success', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.videoInfos = [video];
    const view = render(<Popup />);
    await waitFor(() => view.getByRole('button', { name: 'Download 720p' }));
    expect(view.container.querySelector('.resource-skeleton')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Rescan' }));
    expect(fixture.tabMessage).toHaveBeenLastCalledWith(
      1,
      { command: 'get_video_info', forceRefresh: true },
      expect.any(Function),
    );
  });

  it('explains a slow request, times out, and ignores late replies after a successful retry', async () => {
    const { default: Popup } = await import('./Popup');
    vi.useFakeTimers();
    const replies: Array<(data: unknown) => void> = [];
    fixture.tabMessage.mockImplementation((_id, _message, callback) => {
      replies.push(callback);
    });
    const view = render(<Popup />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(view.getByText('The website is responding slowly. Still checking…')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25000);
    });
    expect(view.getByText('The website did not respond in time. Please try again.')).toBeTruthy();
    await act(async () => {
      replies[0]({ videoInfos: [video] });
    });
    expect(view.queryByRole('button', { name: 'Download 720p' })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Try again' }));
    expect(fixture.tabMessage).toHaveBeenLastCalledWith(
      1,
      { command: 'get_video_info', forceRefresh: true },
      expect.any(Function),
    );
    await act(async () => {
      replies[1]({ videoInfos: [video] });
    });
    expect(view.getByRole('button', { name: 'Download 720p' })).toBeTruthy();
    await act(async () => {
      replies[0]({ error: 'old request failed' });
    });
    expect(view.getByRole('button', { name: 'Download 720p' })).toBeTruthy();
    expect(view.queryByText('Could not read video resources')).toBeNull();
  });

  it('distinguishes failed requests from a completed empty result and allows rescan', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.tabMessage.mockImplementationOnce((_id, _message, callback) => callback({ error: 'site API unavailable' }));
    const view = render(<Popup />);
    await waitFor(() => view.getByText('Could not read video resources'));
    expect(view.queryByText('site API unavailable')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Try again' }));
    await waitFor(() => view.getByRole('button', { name: 'Rescan' }));
    expect(view.queryByText('Could not read video resources')).toBeNull();
    expect(view.container.querySelector('.resource-empty')).toBeTruthy();
    fixture.videoInfos = [video];
    fireEvent.click(view.getByRole('button', { name: 'Rescan' }));
    await waitFor(() => view.getByRole('button', { name: 'Download 720p' }));
  });

  it('recovers from a missing content script without leaving loading active', async () => {
    const { default: Popup } = await import('./Popup');
    fixture.tabMessage.mockImplementation((_id, _message, callback) => {
      Object.assign(chrome.runtime, { lastError: { message: 'Receiving end does not exist.' } });
      callback(undefined);
      delete chrome.runtime.lastError;
    });
    const view = render(<Popup />);
    await waitFor(() => view.getByText('Refresh the video page, then try again.'));
    expect(view.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(view.container.querySelector('.resource-discovery')?.getAttribute('aria-busy')).toBe('false');
  });

  it('handles a missing active tab without throwing or trying to message it', async () => {
    const { default: Popup } = await import('./Popup');
    chrome.tabs.query = ((_query: unknown, callback: (tabs: unknown[]) => void) =>
      callback([])) as typeof chrome.tabs.query;
    const view = render(<Popup />);
    await waitFor(() => view.getByText('Refresh the video page, then try again.'));
    expect(fixture.tabMessage).not.toHaveBeenCalled();
  });

  it('reports an asynchronous tab query failure immediately when Chrome omits the tabs argument', async () => {
    const { default: Popup } = await import('./Popup');
    vi.useFakeTimers();
    const queryCallbacks: Array<(tabs: chrome.tabs.Tab[]) => void> = [];
    chrome.tabs.query = ((_query: unknown, callback: (tabs: chrome.tabs.Tab[]) => void) => {
      queryCallbacks.push(callback);
    }) as typeof chrome.tabs.query;
    const view = render(<Popup />);
    await act(async () => {
      Object.assign(chrome.runtime, { lastError: { message: 'No window with the requested ID.' } });
      for (const callback of queryCallbacks) callback(undefined as unknown as chrome.tabs.Tab[]);
      delete chrome.runtime.lastError;
    });
    expect(view.getByText('Refresh the video page, then try again.')).toBeTruthy();
    expect(view.container.querySelector('.resource-discovery')?.getAttribute('aria-busy')).toBe('false');
    expect(fixture.tabMessage).not.toHaveBeenCalled();
  });

  it('cleans up pending lookup timers and ignores a response after the popup closes', async () => {
    const { default: Popup } = await import('./Popup');
    vi.useFakeTimers();
    let respond!: (data: unknown) => void;
    fixture.tabMessage.mockImplementation((_id, _message, callback) => {
      respond = callback;
    });
    const query = vi.spyOn(chrome.tabs, 'query');
    const view = render(<Popup />);
    view.unmount();
    const queryCount = query.mock.calls.length;
    await act(async () => {
      respond({ videoInfos: [video] });
      await vi.advanceTimersByTimeAsync(31000);
    });
    expect(query).toHaveBeenCalledTimes(queryCount);
    expect(vi.getTimerCount()).toBe(0);
  });
});
