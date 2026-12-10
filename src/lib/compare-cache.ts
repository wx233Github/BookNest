import type { DashboardData } from '@/lib/dashboard-types';
import type { Bookmark } from '@/core/types/bookmark';

/**
 * 上次云端比对结果的缓存。
 *
 * 打开 popup / 设置页时如果等一次真实比对，就要先跑两次 WebDAV 往返（manifest + 整份书签快照），
 * 在移动网络下这就是几秒白屏。首屏先用这份缓存画出来，再补一次真实比对。
 */
export const COMPARE_CACHE_KEY = 'compareCache';

/**
 * 缓存结构版本。compare 的字段口径变化后必须 bump，让旧缓存整体失效。
 *
 * v2：云端/本地数量改为「纯书签」口径（不含文件夹），并有 localBookmarkCount /
 * remoteBookmarkCount 字段。旧版缓存里 remoteManifest.bookmarkCount 是含文件夹的节点总数，
 * 与新版「N 项差异」（纯书签）不同口径，会显示成「143 本地 · 150 云端」却只有「2 项差异」。
 */
export const COMPARE_CACHE_SCHEMA = 3;

export interface CachedCompare {
  schemaVersion: number;
  baseUrl: string;
  compare: DashboardData['compare'];
  /** 生成这份结果时云端 manifest 里的内容指纹：云端没变就能直接复用 */
  manifestChecksum?: string;
  /** 生成这份结果时的本地内容指纹：本地没变也能直接复用 */
  localChecksum?: string;
  /**
   * 上次读到并归一化后的云端书签快照（v3 新增）。
   * 只是「本地改了、云端没变（manifest 指纹一致）」时复用来重新比对，省掉整份快照的下载——
   * 新增/编辑一条书签后立刻打开弹窗，慢就慢在这一步的下载。
   */
  remoteBookmarks?: Bookmark[] | null;
}

const getArea = () => {
  try {
    return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
  } catch {
    return null;
  }
};

/** 读取缓存；换了 WebDAV 地址或缓存结构版本过期后旧缓存不成立，直接当作没有 */
export const readCachedCompare = async (baseUrl: string): Promise<CachedCompare | null> => {
  const area = getArea();
  if (!area || !baseUrl) return null;

  try {
    const stored = (await area.get(COMPARE_CACHE_KEY))[COMPARE_CACHE_KEY] as CachedCompare | undefined;
    if (!stored || stored.baseUrl !== baseUrl) return null;
    // 旧版本写入的缓存没有 schemaVersion（或版本不符）：口径可能不一致，丢弃让上层重新比对
    if (stored.schemaVersion !== COMPARE_CACHE_SCHEMA) return null;
    return stored;
  } catch {
    return null;
  }
};

export const writeCachedCompare = (
  baseUrl: string,
  compare: DashboardData['compare'],
  fingerprints: { manifestChecksum?: string; localChecksum?: string; remoteBookmarks?: Bookmark[] | null } = {},
): void => {
  const area = getArea();
  if (!area || !baseUrl) return;

  try {
    const value: CachedCompare = { schemaVersion: COMPARE_CACHE_SCHEMA, baseUrl, compare, ...fingerprints };
    Promise.resolve(area.set({ [COMPARE_CACHE_KEY]: value })).catch(() => undefined);
  } catch {
    /* 非扩展环境忽略 */
  }
};
