import type { DashboardData } from '@/lib/dashboard-types';

/**
 * 上次云端比对结果的缓存。
 *
 * 打开 popup / 设置页时如果等一次真实比对，就要先跑两次 WebDAV 往返（manifest + 整份书签快照），
 * 在移动网络下这就是几秒白屏。首屏先用这份缓存画出来，再补一次真实比对。
 */
export const COMPARE_CACHE_KEY = 'compareCache';

export interface CachedCompare {
  baseUrl: string;
  compare: DashboardData['compare'];
  /** 生成这份结果时云端 manifest 里的内容指纹：云端没变就能直接复用 */
  manifestChecksum?: string;
  /** 生成这份结果时的本地内容指纹：本地没变也能直接复用 */
  localChecksum?: string;
}

const getArea = () => {
  try {
    return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
  } catch {
    return null;
  }
};

/** 读取缓存；换了 WebDAV 地址后旧缓存不成立，直接当作没有 */
export const readCachedCompare = async (baseUrl: string): Promise<CachedCompare | null> => {
  const area = getArea();
  if (!area || !baseUrl) return null;

  try {
    const stored = (await area.get(COMPARE_CACHE_KEY))[COMPARE_CACHE_KEY] as CachedCompare | undefined;
    return stored && stored.baseUrl === baseUrl ? stored : null;
  } catch {
    return null;
  }
};

export const writeCachedCompare = (
  baseUrl: string,
  compare: DashboardData['compare'],
  fingerprints: { manifestChecksum?: string; localChecksum?: string } = {},
): void => {
  const area = getArea();
  if (!area || !baseUrl) return;

  try {
    const value: CachedCompare = { baseUrl, compare, ...fingerprints };
    Promise.resolve(area.set({ [COMPARE_CACHE_KEY]: value })).catch(() => undefined);
  } catch {
    /* 非扩展环境忽略 */
  }
};
