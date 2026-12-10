import { cloneSettings } from '@/lib/platform-settings';
import { readCachedCompare, writeCachedCompare } from '@/lib/compare-cache';
import { buildDashboardCompare } from '@/lib/dashboard-payload';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';
import type { CompareResult, SyncManifest } from '@/core/types/sync';
import type { Bookmark } from '@/core/types/bookmark';

type ComparePayload = Parameters<typeof buildDashboardCompare>[0];
type CompareEngine = {
  compare: (options?: { manifest?: SyncManifest | null; local?: Bookmark[]; remote?: Bookmark[] | null }) => Promise<CompareResult>;
  loadRemoteManifest: () => Promise<SyncManifest | null>;
  /** 本地快照 + 内容指纹一次取回：两次分别取会把整棵书签树走两遍 */
  getLocalState: () => Promise<{ bookmarks: Bookmark[]; checksum: string }>;
  /** 读取并归一化云端快照（用于缓存复用，避免「只改本地」时重复下载整份快照） */
  loadRemoteBookmarks?: () => Promise<Bookmark[] | null>;
};

export const createDashboardLoader = (deps: {
  loadSettings: () => Promise<SettingsData | null>;
  initializeServices: (settings: SettingsData) => Promise<void>;
  getBookmarkCount: () => Promise<number>;
  getBookmarkChange: () => Promise<{ change: number; period: string }>;
  getLastSyncTime: () => Promise<string | null>;
  getLogs: () => Promise<DashboardData['logs']>;
  getSuggestions: () => Promise<DashboardData['suggestions']>;
  loadTaskResults: () => Promise<DashboardData['taskResults']>;
  hasConfiguredWebdav: (settings: SettingsData | null) => boolean;
  getSyncEngine: () => CompareEngine | null;
  buildCompare: (payload: ComparePayload) => DashboardData['compare'];
  updateCompare: (compare: DashboardData['compare']) => void;
  buildResponse: (payload: {
    baseData: DashboardData;
    compare: DashboardData['compare'];
    bookmarkCount: number;
    bookmarkChange: { change: number; period: string };
    lastSync: string | null;
    logs: DashboardData['logs'];
    suggestions: DashboardData['suggestions'];
    taskResults: DashboardData['taskResults'];
    settings: SettingsData;
  }) => DashboardData;
  cloneSettings?: typeof cloneSettings;
  loadDefaultSettings: () => Promise<SettingsData>;
  onCompareError: (error: unknown) => void;
  getBaseData: () => DashboardData;
}) => {
  const clone = deps.cloneSettings ?? cloneSettings;

  const loadCompare = async (settings: SettingsData | null, mode: 'fetch' | 'cached') => {
    const syncEngine = deps.getSyncEngine();
    if (!(syncEngine && deps.hasConfiguredWebdav(settings))) {
      return deps.buildCompare({ settings });
    }

    const baseUrl = settings?.webdav?.baseUrl.trim() ?? '';
    const cached = await readCachedCompare(baseUrl);

    // 首屏先返回上次的比对结果：真实比对要等 WebDAV 往返，等它等于每次打开都白屏几秒
    if (mode === 'cached') {
      return cached?.compare ?? null;
    }

    try {
      // 云端 manifest 很小，本地指纹只算不联网：两边都没变就直接复用上次结果，
      // 省掉整份云端书签快照的下载（这才是检查慢的大头）。
      const [manifest, localState] = await Promise.all([
        syncEngine.loadRemoteManifest(),
        syncEngine.getLocalState(),
      ]);
      const manifestChecksum = manifest?.checksum || undefined;

      if (
        cached
        && manifestChecksum
        && cached.manifestChecksum === manifestChecksum
        && cached.localChecksum === localState.checksum
      ) {
        return cached.compare;
      }

      // 云端没变、只是本地改了：复用缓存的云端快照重新比对，省掉整份快照下载。
      // 新增/编辑一条书签后立刻打开弹窗会卡几秒，慢的就是这一步的下载。
      if (cached && manifestChecksum && cached.manifestChecksum === manifestChecksum && cached.remoteBookmarks) {
        const compare = await syncEngine.compare({ manifest, local: localState.bookmarks, remote: cached.remoteBookmarks });
        const next = deps.buildCompare({
          settings,
          compareResult: compare,
          remoteManifest: compare.remoteManifest ?? null,
        });
        writeCachedCompare(baseUrl, next, {
          manifestChecksum,
          localChecksum: localState.checksum,
          remoteBookmarks: cached.remoteBookmarks,
        });
        return next;
      }

      // 完整比对：顺带把云端快照缓存下来，供下次「只改本地」时复用
      const remote = syncEngine.loadRemoteBookmarks ? await syncEngine.loadRemoteBookmarks() : undefined;
      const compare = await syncEngine.compare(
        remote === undefined ? { manifest, local: localState.bookmarks } : { manifest, local: localState.bookmarks, remote }
      );
      const next = deps.buildCompare({
        settings,
        compareResult: compare,
        remoteManifest: compare.remoteManifest ?? null,
      });
      writeCachedCompare(baseUrl, next, {
        manifestChecksum,
        localChecksum: localState.checksum,
        ...(remote === undefined ? {} : { remoteBookmarks: remote }),
      });
      return next;
    } catch (error) {
      deps.onCompareError(error);
      return deps.buildCompare({ settings });
    }
  };

  const assemble = async (mode: 'fetch' | 'cached'): Promise<DashboardData | null> => {
    const settings = await deps.loadSettings();
    if (settings) {
      await deps.initializeServices(settings);
    }

    const compare = await loadCompare(settings, mode);
    if (!compare) {
      // cached 模式没有可用的缓存：交给调用方直接跑真实比对，避免先画一个错的状态
      return null;
    }

    // 备份列表不在这里读：它要 PROPFIND + 逐份下载完整快照，而首屏（popup / 同步中心）并不展示它，
    // 备份页自己有独立的列表请求。
    const [
      bookmarkCount,
      bookmarkChange,
      lastSync,
      logs,
      suggestions,
      taskResults,
    ] = await Promise.all([
      deps.getBookmarkCount(),
      deps.getBookmarkChange(),
      deps.getLastSyncTime(),
      deps.getLogs(),
      deps.getSuggestions(),
      deps.loadTaskResults(),
    ]);

    deps.updateCompare(compare);

    return deps.buildResponse({
      baseData: deps.getBaseData(),
      compare,
      bookmarkCount,
      bookmarkChange,
      lastSync,
      logs,
      suggestions,
      taskResults,
      settings: settings ? clone(settings) : await deps.loadDefaultSettings(),
    });
  };

  return {
    getDashboard: async (): Promise<DashboardData> => (await assemble('fetch')) as DashboardData,
    /** 首屏用：命中缓存才返回，否则返回 null 让调用方等真实比对 */
    getDashboardFromCache: () => assemble('cached'),
  };
};
