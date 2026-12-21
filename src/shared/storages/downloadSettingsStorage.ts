import { BaseStorage, createStorage, StorageType } from '@src/shared/storages/base';
import { sanitizeDownloadSubdir } from '@src/shared/utils/sanitizeDownloadSubdir';

export { sanitizeDownloadSubdir } from '@src/shared/utils/sanitizeDownloadSubdir';

/** Persisted download preferences (relative subdir under Chrome's default downloads folder). */
export type DownloadSettings = {
  /**
   * Relative subdirectory under the browser downloads folder (e.g. "Videos").
   * Empty string means save directly in the default downloads folder.
   * Absolute paths and ".." segments are rejected by sanitizeDownloadSubdir.
   */
  downloadSubdir: string;
  /**
   * When true (default), keep `/` in auto filenames so Chrome saves as channel/title.
   * When false, join segments with `-` so the file stays in one folder.
   */
  useChannelFolder: boolean;
  /** Maximum missing HLS segment percentage accepted after retries (0 means strict). */
  maxMissingPercent: number;
  /**
   * How many videos may download at the same time.
   * Extra tasks stay queued until one finishes or fails. Clamped to 1–6.
   */
  maxActiveTasks: number;
};

/** Fewest videos allowed to download at once. One means a strict queue. */
export const MIN_ACTIVE_TASKS = 1;
/** Most videos allowed to download at once. Matches the previous fixed limit. */
export const MAX_ACTIVE_TASKS = 6;

const DEFAULTS: DownloadSettings = {
  downloadSubdir: '',
  useChannelFolder: true,
  maxMissingPercent: 10,
  maxActiveTasks: MAX_ACTIVE_TASKS,
};

/** Older installations use the default; invalid values cannot expand tolerance past 10%. */
export function getMaxMissingPercent(settings: Partial<DownloadSettings> | null | undefined): number {
  const value = settings?.maxMissingPercent;
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(10, Math.max(0, value)) : 10;
}

/**
 * Read how many videos may download at once.
 * Missing or invalid stored values stay at 6 so older installs keep the previous behavior.
 */
export function getMaxActiveTasks(settings: Partial<DownloadSettings> | null | undefined): number {
  const value = settings?.maxActiveTasks;
  if (typeof value !== 'number' || !Number.isFinite(value)) return MAX_ACTIVE_TASKS;
  return Math.min(MAX_ACTIVE_TASKS, Math.max(MIN_ACTIVE_TASKS, Math.round(value)));
}

/**
 * Read useChannelFolder with a true default so older stored objects without the field stay nested.
 */
export function isUseChannelFolderEnabled(settings: Partial<DownloadSettings> | null | undefined): boolean {
  return settings?.useChannelFolder !== false;
}

/**
 * Prefix a sanitized basename with a relative subdir for chrome.downloads.download({ filename }).
 * OPFS keys must stay basename-only; call this only at final disk-save time.
 */
export function withDownloadSubdir(basename: string, subdir: string): string {
  const dir = sanitizeDownloadSubdir(subdir);
  return dir ? `${dir}/${basename}` : basename;
}

type DownloadSettingsStorage = BaseStorage<DownloadSettings> & {
  /** Update downloadSubdir after sanitizing. */
  setDownloadSubdir: (value: string) => Promise<string>;
  /** Persist whether auto filenames keep `channel/title` as a nested folder. */
  setUseChannelFolder: (value: boolean) => Promise<boolean>;
  setMaxMissingPercent: (value: number) => Promise<number>;
  /** Persist the simultaneous-download limit after clamping it to 1–6. */
  setMaxActiveTasks: (value: number) => Promise<number>;
};

const storage = createStorage<DownloadSettings>('download-settings', DEFAULTS, {
  storageType: StorageType.Local,
  liveUpdate: true,
});

const downloadSettingsStorage: DownloadSettingsStorage = {
  ...storage,

  setDownloadSubdir: async (value: string) => {
    const cleaned = sanitizeDownloadSubdir(value);
    await storage.set(prev => ({ ...DEFAULTS, ...prev, downloadSubdir: cleaned }));
    return cleaned;
  },

  setUseChannelFolder: async (value: boolean) => {
    const next = Boolean(value);
    await storage.set(prev => ({ ...DEFAULTS, ...prev, useChannelFolder: next }));
    return next;
  },

  setMaxMissingPercent: async value => {
    const next = getMaxMissingPercent({ maxMissingPercent: value });
    await storage.set(prev => ({ ...DEFAULTS, ...prev, maxMissingPercent: next }));
    return next;
  },

  setMaxActiveTasks: async value => {
    const next = getMaxActiveTasks({ maxActiveTasks: value });
    await storage.set(prev => ({ ...DEFAULTS, ...prev, maxActiveTasks: next }));
    return next;
  },
};

/**
 * Read and re-sanitize the configured download subdirectory (for background downloaders).
 */
export async function getDownloadSubdir(): Promise<string> {
  const settings = await downloadSettingsStorage.get();
  return sanitizeDownloadSubdir(settings.downloadSubdir ?? '');
}

export default downloadSettingsStorage;
