import { buildSanitizedDownloadFilenameWithExtension } from './sanitizeDownloadFilename';
import { sanitizeDownloadSubdir } from './sanitizeDownloadSubdir';

export type MdmMediaFormat = 'mp4' | 'webm' | 'm3u8';

export interface MdmRpcConfig {
  port: number;
  token: string;
}

export interface MdmTransferRequest {
  url: string;
  format: MdmMediaFormat;
  fileName: string;
  /** Relative subdirectory configured by the extension for downloaded files. */
  downloadSubdir?: string;
  pageUrl?: string;
  headers?: Record<string, string>;
}

export interface MdmTransferResult {
  gid: string;
  size: number;
}

type RpcResponse = {
  jsonrpc?: string;
  id?: string;
  result?: unknown;
  error?: { code?: number; message?: string };
};

export type FetchLike = typeof fetch;

const MDM_DOWNLOAD_FOLDER_REJECTION =
  "from a web page, a browser add-on or the local network, it must be one of MDM's download folders";

/**
 * Check whether a token contains whitespace or an ASCII control character.
 *
 * @param token Token to inspect.
 * @returns True when the token contains a disallowed character.
 */
function hasInvalidTokenCharacter(token: string): boolean {
  return Array.from(token).some(character => {
    const code = character.charCodeAt(0);
    return /\s/u.test(character) || code <= 0x1f || code === 0x7f;
  });
}

/**
 * Validate and normalize untrusted local MDM RPC configuration.
 *
 * @param value Candidate configuration read from extension storage or a message.
 * @returns A normalized configuration when the port and token are valid, otherwise null.
 */
export function normalizeMdmConfig(value: unknown): MdmRpcConfig | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<MdmRpcConfig>;
  if (
    !Number.isInteger(candidate.port) ||
    candidate.port < 1024 ||
    candidate.port > 65535 ||
    typeof candidate.token !== 'string' ||
    candidate.token.length < 16 ||
    candidate.token.length > 1024 ||
    hasInvalidTokenCharacter(candidate.token)
  ) {
    return null;
  }
  return { port: candidate.port, token: candidate.token };
}

/**
 * Build the loopback JSON-RPC endpoint for an MDM configuration.
 *
 * @param config Validated local MDM RPC configuration.
 * @returns The loopback JSON-RPC URL.
 */
function rpcUrl(config: MdmRpcConfig): string {
  return `http://127.0.0.1:${config.port}/jsonrpc`;
}

/**
 * Call one aria2 JSON-RPC method exposed by the local MDM instance.
 *
 * @param config Validated local MDM RPC configuration.
 * @param method aria2 method name without the `aria2.` prefix.
 * @param args Method arguments excluding the authentication token.
 * @param fetchImpl Fetch implementation used for production or tests.
 * @returns The `result` value returned by the JSON-RPC server.
 */
export async function callMdmRpc(
  config: MdmRpcConfig,
  method: string,
  args: unknown[],
  fetchImpl: FetchLike = fetch,
): Promise<unknown> {
  const requestId = crypto.randomUUID();
  const response = await fetchImpl(rpcUrl(config), {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: requestId,
      method: `aria2.${method}`,
      params: [`token:${config.token}`, ...args],
    }),
  });
  if (!response.ok) throw new Error(`MDM RPC HTTP ${response.status}`);
  const body = (await response.json()) as RpcResponse;
  if (body.jsonrpc !== '2.0' || body.id !== requestId) throw new Error('Invalid MDM RPC response');
  if (body.error) throw new Error(body.error.message || 'MDM RPC rejected the request');
  return body.result;
}

/**
 * Verify that the configured JSON-RPC endpoint belongs to Mister Download Manager.
 *
 * @param config Validated local MDM RPC configuration.
 * @param fetchImpl Fetch implementation used for production or tests.
 * @returns A promise that resolves when the endpoint identity is valid.
 */
export async function verifyMdm(config: MdmRpcConfig, fetchImpl: FetchLike = fetch): Promise<void> {
  const value = (await callMdmRpc(config, 'getVersion', [], fetchImpl)) as {
    server?: unknown;
    enabledFeatures?: unknown;
  };
  const names = [value?.server, ...(Array.isArray(value?.enabledFeatures) ? value.enabledFeatures : [])];
  if (!names.some(name => typeof name === 'string' && /^Mister Download Manager(?:\s|$)/i.test(name))) {
    throw new Error('The configured endpoint is not Mister Download Manager');
  }
}

/**
 * Check whether a response prefix has the expected container signature.
 *
 * @param bytes Response prefix bytes.
 * @param format Expected media format.
 * @returns True when the prefix matches the selected media container.
 */
function mediaHeaderLooksValid(bytes: Uint8Array, format: MdmMediaFormat): boolean {
  if (format === 'm3u8') return new TextDecoder().decode(bytes).trimStart().startsWith('#EXTM3U');
  if (format === 'webm') {
    return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }
  if (bytes.length < 8) return false;
  const marker = String.fromCharCode(...bytes.slice(4, 8));
  return /^(?:ftyp|styp|moov|moof|mdat|wide|free|skip|uuid)$/.test(marker);
}

/**
 * Check whether a response content type is allowed for the selected media format.
 *
 * @param contentType Response Content-Type header.
 * @param format Expected media format.
 * @returns True when the content type is allowed.
 */
function allowedMediaMime(contentType: string, format: MdmMediaFormat): boolean {
  const mime = contentType.split(';', 1)[0].trim().toLowerCase();
  if (format === 'm3u8') {
    return new Set(['application/vnd.apple.mpegurl', 'application/x-mpegurl', 'audio/mpegurl', 'audio/x-mpegurl', 'text/plain']).has(mime);
  }
  if (format === 'webm') return mime === 'video/webm' || mime === 'application/octet-stream';
  return mime === 'video/mp4' || mime === 'application/mp4' || mime === 'application/octet-stream';
}

/**
 * Read a small response prefix without buffering the complete media file.
 *
 * @param response Response whose body should be sampled.
 * @returns Up to the first 16 bytes of the response body.
 */
async function readPrefix(response: Response): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < 16) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value) {
        chunks.push(next.value);
        size += next.value.byteLength;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Probe a media URL and reject HTML or malformed responses before handing it to MDM.
 *
 * @param request URL and media format to probe.
 * @param fetchImpl Fetch implementation used for production or tests.
 * @returns The media size reported by the range response.
 */
export async function probeMdmMedia(
  request: Pick<MdmTransferRequest, 'url' | 'format'>,
  fetchImpl: FetchLike = fetch,
): Promise<{ size: number }> {
  const response = await fetchImpl(request.url, {
    headers: { Range: 'bytes=0-15' },
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`Media URL returned HTTP ${response.status}`);
  const contentType = response.headers.get('content-type') || '';
  const disposition = response.headers.get('content-disposition') || '';
  if (!allowedMediaMime(contentType, request.format) || /\.html?\b/i.test(disposition)) {
    throw new Error('Media URL returned HTML or an unsupported content type');
  }
  const prefix = await readPrefix(response);
  if (!mediaHeaderLooksValid(prefix, request.format)) throw new Error('Media file header is invalid');
  const contentLength = Number(response.headers.get('content-length'));
  const contentRange = /^bytes\s+0-\d+\/(\d+)$/i.exec(response.headers.get('content-range') || '');
  const size = contentRange ? Number(contentRange[1]) : contentLength;
  if (!Number.isSafeInteger(size) || size < 16) throw new Error('Media URL size is invalid');
  return { size };
}

/**
 * Build aria2 options for a media task, including a safe output name and page headers.
 *
 * @param request Media URL, format, filename, and source-page metadata.
 * @param userAgent User agent to send with the MDM request.
 * @returns aria2 options accepted by the `addUri` method.
 */
export function buildMdmOptions(
  request: MdmTransferRequest,
  userAgent = globalThis.navigator?.userAgent || 'Mozilla/5.0',
): Record<string, unknown> {
  const extension = request.format === 'm3u8' ? 'ts' : request.format;
  const downloadSubdir = sanitizeDownloadSubdir(request.downloadSubdir || '');
  const options: Record<string, unknown> = {
    out: buildSanitizedDownloadFilenameWithExtension(request.fileName, extension).split('/').pop(),
    'user-agent': userAgent,
  };
  if (downloadSubdir) options.dir = downloadSubdir;
  const pageUrl = request.pageUrl || request.headers?.Referer;
  try {
    const page = new URL(pageUrl || '');
    if (/^https?:$/.test(page.protocol) && !page.username && !page.password) {
      page.hash = '';
      options.referer = page.href;
      const origin = request.headers?.Origin || page.origin;
      if (origin === page.origin) options.header = [`Origin: ${origin}`];
    }
  } catch {
    // MDM can still download public media without a page URL.
  }
  return options;
}

/**
 * Validate a media URL and submit it to the local MDM instance.
 *
 * @param config Validated local MDM RPC configuration.
 * @param request Media URL, format, filename, and source-page metadata.
 * @param fetchImpl Fetch implementation used for production or tests.
 * @returns The MDM task identifier and probed media size.
 */
export async function submitMdmDownload(
  config: MdmRpcConfig,
  request: MdmTransferRequest,
  fetchImpl: FetchLike = fetch,
): Promise<MdmTransferResult> {
  const media = await probeMdmMedia(request, fetchImpl);
  const options = buildMdmOptions(request);
  let gid: unknown;
  try {
    gid = await callMdmRpc(config, 'addUri', [[request.url], options], fetchImpl);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!options.dir || !message.includes(MDM_DOWNLOAD_FOLDER_REJECTION)) throw error;
    const retryOptions = { ...options };
    delete retryOptions.dir;
    gid = await callMdmRpc(config, 'addUri', [[request.url], retryOptions], fetchImpl);
  }
  if (typeof gid !== 'string' || !gid) throw new Error('MDM did not return a task identifier');
  return { gid, size: media.size };
}

