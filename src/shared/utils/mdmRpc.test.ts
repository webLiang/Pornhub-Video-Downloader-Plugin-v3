import { describe, expect, it, vi } from 'vitest';
import { buildMdmOptions, normalizeMdmConfig, probeMdmMedia, submitMdmDownload } from './mdmRpc';

describe('mdmRpc', () => {
  it('accepts only a local RPC port and a non-empty token', () => {
    expect(normalizeMdmConfig({ port: 6800, token: '0123456789abcdef' })).toEqual({
      port: 6800,
      token: '0123456789abcdef',
    });
    expect(normalizeMdmConfig({ port: 6800, token: '0123456789ab cdef' })).toBeNull();
    expect(normalizeMdmConfig({ port: 6800, token: 'short' })).toBeNull();
    expect(normalizeMdmConfig({ port: 80, token: '0123456789abcdef' })).toBeNull();
  });

  it('passes the page referer and origin to MDM options', () => {
    expect(
      buildMdmOptions({
        url: 'https://cdn.example/video.mp4',
        format: 'mp4',
        fileName: 'title',
        pageUrl: 'https://www.example/watch?id=1',
      }),
    ).toMatchObject({
      out: 'title.mp4',
      referer: 'https://www.example/watch?id=1',
      header: ['Origin: https://www.example'],
    });
  });

  it('passes the configured download subdirectory to MDM', () => {
    expect(
      buildMdmOptions({
        url: 'https://cdn.example/video.mp4',
        format: 'mp4',
        fileName: 'title',
        downloadSubdir: 'Videos\\2026',
      }),
    ).toMatchObject({
      out: 'title.mp4',
      dir: 'Videos/2026',
    });
  });

  it('omits an empty MDM download directory', () => {
    expect(
      buildMdmOptions({
        url: 'https://cdn.example/video.mp4',
        format: 'mp4',
        fileName: 'title',
        downloadSubdir: '',
      }),
    ).not.toHaveProperty('dir');
  });

  it('rejects an HTML response before MDM receives the URL', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response('<html>error</html>', {
        status: 200,
        headers: { 'content-type': 'text/html', 'content-length': '18' },
      }),
    );
    await expect(
      probeMdmMedia({ url: 'https://cdn.example/video.mp4', format: 'mp4' }, fetchImpl),
    ).rejects.toThrow('HTML');
  });

  it('retries once without dir when MDM rejects an unregistered download folder', async () => {
    const requests: Request[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(new Request(input, init));
      if (requests.length === 1) {
        return new Response(
          new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]),
          {
            status: 206,
            headers: {
              'content-type': 'video/mp4',
              'content-length': '16',
              'content-range': 'bytes 0-15/16',
            },
          },
        );
      }
      if (requests.length === 2) {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: JSON.parse(await requests[1].clone().text()).id,
            error: {
              code: 1,
              message:
                "dir: from a web page, a browser add-on or the local network, it must be one of MDM's download folders",
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: JSON.parse(await requests[2].clone().text()).id,
          result: 'gid-1',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    await expect(
      submitMdmDownload(
        { port: 6800, token: '0123456789abcdef' },
        {
          url: 'https://cdn.example/video.mp4',
          format: 'mp4',
          fileName: 'title',
          downloadSubdir: 'Videos/2026',
        },
        fetchImpl,
      ),
    ).resolves.toEqual({ gid: 'gid-1', size: 16 });

    expect(requests).toHaveLength(3);
    const firstOptions = JSON.parse(await requests[1].clone().text()).params[2];
    const retryOptions = JSON.parse(await requests[2].clone().text()).params[2];
    expect(firstOptions).toMatchObject({ dir: 'Videos/2026', out: 'title.mp4' });
    expect(retryOptions).toEqual({ 'user-agent': firstOptions['user-agent'], out: 'title.mp4' });
  });

  it('keeps the existing failure path for other MDM errors', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body && typeof init.body === 'string') {
        return new Response(
          JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(init.body).id, error: { message: 'authentication failed' } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]),
        {
          status: 206,
          headers: {
            'content-type': 'video/mp4',
            'content-length': '16',
            'content-range': 'bytes 0-15/16',
          },
        },
      );
    }) as typeof fetch;

    await expect(
      submitMdmDownload(
        { port: 6800, token: '0123456789abcdef' },
        {
          url: 'https://cdn.example/video.mp4',
          format: 'mp4',
          fileName: 'title',
          downloadSubdir: 'Videos/2026',
        },
        fetchImpl,
      ),
    ).rejects.toThrow('authentication failed');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
