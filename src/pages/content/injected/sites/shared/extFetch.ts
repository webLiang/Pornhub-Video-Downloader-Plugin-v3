type ExtFetchTextResponse = {
  ok?: boolean;
  status?: number;
  text?: string;
  url?: string;
  error?: string;
};

type ExtFetchOptions = {
  /** Send the browser cookie jar. Needed when a same-site player hop checks the session. */
  credentials?: 'include';
  /** Bound a resource lookup without changing the download transfer timeout. */
  timeoutMs?: number;
};

/**
 * Fetch text from the service worker so a cross-origin player API is not blocked by page CORS.
 */
export async function fetchTextViaExtension(
  url: string,
  headers?: Record<string, string>,
  options?: ExtFetchOptions,
): Promise<string> {
  const page = await fetchPageViaExtension(url, headers, options);
  return page.text;
}

/**
 * Same as fetchTextViaExtension, plus the final URL after redirects.
 */
export async function fetchPageViaExtension(
  url: string,
  headers?: Record<string, string>,
  options?: ExtFetchOptions,
): Promise<{ text: string; url: string }> {
  const res = (await chrome.runtime.sendMessage({
    type: 'ext-fetch-text',
    url,
    headers,
    credentials: options?.credentials,
    timeoutMs: options?.timeoutMs,
  })) as ExtFetchTextResponse | undefined;

  if (!res?.ok || typeof res.text !== 'string') {
    throw new Error(res?.error || `ext-fetch-text failed (${res?.status ?? 'no response'})`);
  }
  return { text: res.text, url: res.url || url };
}

/**
 * Prefer a same-tab fetch (cookies / CF already solved), then fall back to the SW.
 */
export async function fetchTextPreferPage(
  url: string,
  headers?: Record<string, string>,
  options?: ExtFetchOptions,
): Promise<string> {
  const abort = new AbortController();
  const timer = options?.timeoutMs ? setTimeout(() => abort.abort(), options.timeoutMs) : undefined;
  try {
    const init: RequestInit = { headers, signal: abort.signal };
    const response = await fetch(url, init);
    if (response.ok) {
      return await response.text();
    }
    console.warn('[extFetch] page fetch not ok', response.status, url);
  } catch (error) {
    // Retrying the same stalled endpoint in the worker doubles the wait. Let
    // the popup offer a retry instead of keeping an in-flight lookup forever.
    if (abort.signal.aborted) throw new Error('Resource lookup timed out');
    console.warn('[extFetch] page fetch failed, falling back to SW', error);
  } finally {
    clearTimeout(timer);
  }
  return fetchTextViaExtension(url, headers, options);
}
