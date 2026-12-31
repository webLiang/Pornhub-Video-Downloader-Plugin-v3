import {
  fetchHuangguoPlayback,
  HUANGGUO_WATCH_PATH,
  isHuangguoEpisode,
  isHuangguoMediaId,
} from '@pages/content/injected/sites/huangguo/bridge';
import domains from '@pages/content/injected/sites/huangguo/domains.json';
import type { HuangguoSeries } from '@pages/content/injected/sites/huangguo/getUrls';
import {
  buildOpfsFileNameForTask,
  type DownloadTask,
  type DownloadTaskInput,
  type DownloadTaskFormat,
} from '@src/shared/storages/downloadQueueStorage';
import { sanitizeDownloadFilenameStem } from '@src/shared/utils/sanitizeDownloadFilename';

/** Only a known watch page may supply the origin for a credentialed playback request. */
function watchOrigin(pageUrl: string, id: string): string {
  const url = new URL(pageUrl);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    !domains.includes(url.hostname.split('.').slice(-2).join('.')) ||
    !isHuangguoMediaId(id, 19) ||
    url.pathname.match(HUANGGUO_WATCH_PATH)?.[1] !== id
  ) {
    throw new Error('Invalid Huangguo watch page');
  }
  return url.origin;
}

/** Persist only stable episode information while waiting for a free download slot. */
export function buildSeriesTasks(pageUrl: string, series: HuangguoSeries): DownloadTaskInput[] {
  const origin = watchOrigin(pageUrl, series?.id);
  const { id, title, episodes, currentEpisode } = series;
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    !Array.isArray(episodes) ||
    !episodes.every(isHuangguoEpisode) ||
    !episodes.includes(currentEpisode)
  ) {
    throw new Error('Invalid Huangguo episode list');
  }
  const ordered = [...new Set(episodes)].sort((a, b) => a - b);
  if (ordered.length < 2) throw new Error('Missing Huangguo episodes');
  const name = sanitizeDownloadFilenameStem(title, 100);
  return ordered.map(episode => ({
    huangguoEpisode: { id, episode },
    resolveOnStart: true,
    fileName: `${name} 第${String(episode).padStart(2, '0')}集`,
    pageUrl: `${origin}/video/${id}/${episode === 1 ? '' : `ep-${episode}/`}`,
    quality: 'default',
    format: 'm3u8',
    url: '',
  }));
}

/** Revalidate persisted metadata on worker restart and use this episode's own CDN headers. */
export async function resolveHuangguoTask(task: DownloadTask, signal: AbortSignal) {
  const { id, episode } = task.huangguoEpisode;
  const origin = watchOrigin(task.pageUrl, id);
  if (!isHuangguoEpisode(episode)) throw new Error('Invalid Huangguo episode');
  const media = await fetchHuangguoPlayback(id, episode, origin, signal);
  if (!media) throw new Error(`Huangguo: episode ${episode} unavailable`);
  const format: DownloadTaskFormat = /\.mp4(?:$|[?#])/i.test(media.videoUrl) ? 'mp4' : 'm3u8';
  return {
    url: media.videoUrl,
    format,
    headers: { ...media.headers, Origin: origin, Referer: task.pageUrl },
    opfsCacheFileName: buildOpfsFileNameForTask(task.id, format),
    targetSegment: format === 'mp4' ? 1 : task.targetSegment,
  };
}
