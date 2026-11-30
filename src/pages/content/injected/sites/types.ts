/** Sniff result shape shared by popup and background */
export interface SiteVideoInfo {
  quality: string;
  videoUrl: string;
  format: 'm3u8' | 'mp4' | 'webm';
  title: string;
  /**
   * Optional Origin/Referer overrides for CDN fetches.
   * Merged on top of popup headers built from the tab URL.
   */
  headers?: Record<string, string>;
  /** Alternate rendition playlists that may supply an aligned missing HLS segment. */
  fallbackUrls?: string[];
}

export type SiteGetUrls = (options?: { forceRefresh?: boolean }) => Promise<SiteVideoInfo[]>;
