import type { DashboardData } from '@/lib/dashboard-types';
import type { SyncProgress } from '@/core/types/sync';
import { formatRelative } from '@/lib/utils';
import { getCompareBookmarkCounts, getSyncCenterPresentation, type SyncCenterLayout } from '@/lib/view-models';

type Difference = DashboardData['compare']['differences'][number];

export const getSyncCenterViewModel = (compare: Pick<DashboardData['compare'], 'status' | 'differences'>) => {
  const localCount = compare.differences.filter((item) => item.type === 'added').length;
  const remoteCount = compare.differences.filter((item) => item.type === 'deleted').length;
  const modifiedCount = compare.differences.filter((item) => item.type === 'modified').length;
  const hasDifferences = compare.differences.length > 0;

  return {
    hasDifferences,
    localCount,
    remoteCount,
    modifiedCount,
    primaryAction: hasDifferences && remoteCount >= localCount ? 'syncPull' : hasDifferences ? 'syncPush' : 'refresh',
} as const;
};

/**
 * 差异行 chip 的文字：文件夹用名称，书签用域名。
 *
 * 书签标题常被站点写成一整句，行内只放得下两三个短标签；文件夹名是用户自己起的、天然短，
 * 一个「游戏」就能代表里面几十条。两种都不能解析出名字时退回标题。
 */
export const getSyncDiffChipLabel = (bookmark: Difference['bookmark']): string => {
  if (bookmark.type === 'folder') return bookmark.title;

  if (bookmark.url) {
    try {
      return new URL(bookmark.url).hostname.replace(/^www\./, '');
    } catch {
      /* 地址不合法则退回标题 */
    }
  }

  return bookmark.title;
};

/** 差异行只展示前几条：文件夹优先（代表一批内容），再用书签域名，同名只留一个 */
export const getSyncDiffChips = (items: Difference[], limit = 2): string[] => {
  const folders = items.filter((item) => item.bookmark.type === 'folder');
  const leaves = items.filter((item) => item.bookmark.type !== 'folder');
  const chips: string[] = [];

  for (const item of [...folders, ...leaves]) {
    if (chips.length >= limit) break;
    const label = getSyncDiffChipLabel(item.bookmark);
    if (label && !chips.includes(label)) chips.push(label);
  }

  return chips;
};

/**
 * 一条差异属于哪一类（用于界面分组、标签与动作）。
 * 依据「哪一侧改的 side」+ 差异类型：
 * - 本地侧：本地新增 / 本地修改 / 本地已删除
 * - 云端侧：云端独有 / 云端修改 / 云端删除（云端删了、本地还留着）
 * - 两侧都动：两边都有改动
 */
export type SyncDiffCategory =
  | 'localAdded'
  | 'localModified'
  | 'localDeleted'
  | 'remoteOnly'
  | 'remoteModified'
  | 'remoteDeleted'
  | 'both';

/** 差异详情筛选方向：'all' + 七个分类 */
export type SyncDetailDirection = 'all' | SyncDiffCategory;

/** 没有 side 的旧数据按类型保守归一：删除看 deletedLocally，修改当两侧，新增当本地 */
const sideOfDiff = (item: Difference): 'local' | 'remote' | 'both' =>
  item.side
  ?? (item.type === 'deleted' ? (item.deletedLocally ? 'local' : 'remote') : item.type === 'modified' ? 'both' : 'local');

export const getDiffCategory = (item: Difference): SyncDiffCategory => {
  const side = sideOfDiff(item);
  if (side === 'both') return 'both';
  if (side === 'local') {
    return item.type === 'added' ? 'localAdded' : item.type === 'modified' ? 'localModified' : 'localDeleted';
  }
  return item.type === 'added' ? 'remoteDeleted' : item.type === 'modified' ? 'remoteModified' : 'remoteOnly';
};

export const getSyncCenterDetailItems = (
  differences: Difference[],
  options: {
    direction: SyncDetailDirection;
    nodeType: 'all' | 'bookmark' | 'folder';
    keyword: string;
    limit: number;
  }
) => {
  const keyword = options.keyword.trim().toLowerCase();
  return differences
    .filter((item) => options.direction === 'all' || getDiffCategory(item) === options.direction)
    .filter((item) => options.nodeType === 'all' || (item.bookmark.type ?? 'bookmark') === options.nodeType)
    .filter((item) => !keyword || item.bookmark.title.toLowerCase().includes(keyword))
    .slice(0, options.limit);
};

const CATEGORY_ORDER: SyncDiffCategory[] = ['localAdded', 'localModified', 'localDeleted', 'remoteOnly', 'remoteModified', 'remoteDeleted', 'both'];

/**
 * 差异详情筛选条上每个分类的计数。必须与 {@link getSyncCenterDetailItems} 同口径（含文件夹、按条目数），
 * 否则「全部」和各类之和会对不上。
 */
export const getSyncDetailDirectionCounts = (differences: Difference[]): Record<SyncDetailDirection, number> => {
  const counts = { all: differences.length } as Record<SyncDetailDirection, number>;
  for (const key of CATEGORY_ORDER) counts[key] = 0;
  for (const item of differences) counts[getDiffCategory(item)] += 1;
  return counts;
};

export type SyncCenterDiffGroup = {
  key: SyncDiffCategory;
  icon: string;
  iconClass: string;
  label: string;
  count: number;
  chips: string[];
};

export type SyncCenterCardModel = {
  layout: SyncCenterLayout;
  headline: string;
  conclusionIsAligned: boolean;
  statusTone: 'good' | 'bad' | 'warn';
  statusGlyph: string;
  /** 正在下载/上传/写本地：显示进度块而不是结论块 */
  busy: boolean;
  headerTitle: string;
  progressLabel: string;
  barPercent: number;
  hasRealProgress: boolean;
  /** 已完成阶段数：读取 0 / 写入 1 / 完成 2 */
  donePhases: number;
  barLocal: number;
  barRemote: number;
  localBookmarkCount: number;
  differenceLabel: string;
  diffRows: SyncCenterDiffGroup[];
  /** 纯书签口径的两类差异计数：详情页筛选用同一口径，避免和卡片上的数字对不上 */
  remoteOnlyCount: number;
  locallyDeletedCount: number;
  /** 正在同步的是什么动作：上传 / 下载 / 合并 / 处理 */
  actionLabel: string;
  primaryActionLabel: string;
  /** 主按钮点击时该执行的方向：push=上传 / pull=下载 / merge=合并 */
  primaryAction: 'push' | 'pull' | 'merge';
  rhythmItems: string[];
  lastDurationMs?: number;
};

const formatDurationShort = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);

/**
 * 同步中心主卡的展示模型。
 *
 * 这一堆派生值原先内联在 dashboard-tab 里（30 多个变量 + 条件链），
 * 既没法单测，也让页面组件只剩不到一半是布局。这里收敛成纯函数：
 * 输入 compare / 同步状态 / 当前进度，输出卡片要显示的所有文案与数字。
 */
export const getSyncCenterCard = (input: {
  compare: DashboardData['compare'];
  syncState: DashboardData['syncState'];
  general: { scheduledSyncEnabled: boolean; syncIntervalMinutes: number; syncStrategy: 'merge' | 'pull_remote' | 'push_local' };
  /** 本地纯书签数（页面快照计数）；compare 里的同名字段可能缺失 */
  localBookmarkCount: number;
  /** 正在展示的进度；null 表示没有同步在跑 */
  shownProgress: { phase: SyncProgress['phase']; processed: number; total: number } | null;
  isHoldingCompletion: boolean;
  syncAction?: 'push' | 'pull' | 'merge';
  lastRuntimeDurationMs?: number;
  now?: number;
}): SyncCenterCardModel => {
  const { compare, syncState, general, shownProgress, isHoldingCompletion, syncAction } = input;
  const now = input.now ?? Date.now();

  const localBookmarkCount = input.localBookmarkCount;
  const remoteBookmarkCount = compare.remoteManifest?.bookmarkCount;
  const presentation = getSyncCenterPresentation({
    status: compare.status,
    hasDifferences: compare.differences.length > 0,
    localBookmarkCount,
    remoteBookmarkCount,
  });
  const { layout, headline, countsAligned } = presentation;

  // 差异按真实构成分组：本地已删除与云端独有是两件不同的事，不能混在一起出 chip
  const ofType = (type: 'added' | 'modified' | 'deleted') => compare.differences.filter((diff) => diff.type === type);
  const addedDiffs = ofType('added');
  // 数字统一按「纯书签」口径：文件夹只是容器，计入数量会让人以为书签变多了
  const bookmarkOnly = (diffs: typeof addedDiffs) => diffs.filter((diff) => diff.bookmark.type !== 'folder');
  const differenceBookmarkCount = bookmarkOnly(compare.differences).length;
  const differenceFolderCount = compare.differences.length - differenceBookmarkCount;
  // 本地/云端两条数字与「N 项差异」同源推导（见 getCompareBookmarkCounts），与 popup 共用
  const { local: summaryLocalCount, remote: summaryRemoteCount } = getCompareBookmarkCounts(compare, localBookmarkCount);
  // 只有文件夹差异时说「0 项差异」等于自相矛盾
  const differenceLabel = differenceBookmarkCount > 0
    ? `${differenceBookmarkCount} 项差异`
    : `${differenceFolderCount} 个文件夹`;

  // 按「差异属于哪一类」分组：与详情分类、动作一一对应（三方判定的 side 决定归类）
  const categoryMeta: Record<SyncDiffCategory, { icon: string; iconClass: string; label: string }> = {
    localAdded: { icon: '↑', iconClass: 'bg-primary', label: '本地新增' },
    localModified: { icon: '✎', iconClass: 'bg-primary', label: '本地修改' },
    localDeleted: { icon: '×', iconClass: 'bg-[hsl(var(--destructive))]', label: '本地已删除' },
    remoteOnly: { icon: '↓', iconClass: 'bg-[hsl(var(--warning))]', label: '云端独有' },
    remoteModified: { icon: '✎', iconClass: 'bg-[hsl(var(--warning))]', label: '云端修改' },
    remoteDeleted: { icon: '↓', iconClass: 'bg-[hsl(var(--warning))]', label: '云端删除' },
    both: { icon: '⇄', iconClass: 'bg-[#8b5cf6]', label: '两边都有改动' },
  };
  const diffRows: SyncCenterDiffGroup[] = CATEGORY_ORDER
    .map((key) => ({ key, diffs: compare.differences.filter((diff) => getDiffCategory(diff) === key), ...categoryMeta[key] }))
    .map(({ key, diffs, icon, iconClass, label }) => ({
      key,
      icon,
      iconClass,
      label,
      count: bookmarkOnly(diffs).length,
      chips: getSyncDiffChips(diffs),
    }))
    .filter((row) => row.count > 0);

  const locallyDeletedCount = compare.differences.filter((diff) => getDiffCategory(diff) === 'localDeleted' && diff.bookmark.type !== 'folder').length;
  const remoteOnlyCount = compare.differences.filter((diff) => getDiffCategory(diff) === 'remoteOnly' && diff.bookmark.type !== 'folder').length;
  // 主按钮跟着「这次实际的方向」走，和 popup 的「同步 · 上传 / 同步 · 下载 / 合并冲突」一致，不再固定按策略文案
  const categories = compare.differences.map((diff) => getDiffCategory(diff));
  const onlyLocal = categories.length > 0 && categories.every((c) => c === 'localAdded' || c === 'localModified' || c === 'localDeleted');
  const onlyRemote = categories.length > 0 && categories.every((c) => c === 'remoteOnly' || c === 'remoteModified' || c === 'remoteDeleted');
  const onlyLocalDeleted = categories.length > 0 && categories.every((c) => c === 'localDeleted');
  const primaryAction: 'push' | 'pull' | 'merge' = onlyLocal ? 'push' : onlyRemote ? 'pull' : 'merge';
  // 只有「本地删除、云端还留着」时仍叫「删除云端」更直白；其余用「同步 · 上传 / 同步 · 下载 / 合并冲突」
  const primaryActionLabel = categories.length === 0
    ? '同步'
    : onlyLocalDeleted
      ? '删除云端'
      : onlyLocal
        ? '同步 · 上传'
        : onlyRemote
          ? '同步 · 下载'
          : '合并冲突';

  const actionLabel = syncAction === 'pull' ? '下载' : syncAction === 'merge' ? '合并' : syncAction === 'push' ? '上传' : '处理';
  const busy = Boolean(shownProgress) && !isHoldingCompletion;
  const barPercent = isHoldingCompletion
    ? 100
    // 完成态一律满格：末次进度事件的 total 是「本次改动条数」，改动为 0 时会算出 0%
    : shownProgress && shownProgress.total > 0
      ? Math.round((shownProgress.processed / shownProgress.total) * 100)
      : 0;
  const donePhases = isHoldingCompletion ? 3 : shownProgress?.phase === 'finalizing' ? 2 : shownProgress?.phase === 'processing' ? 1 : 0;
  const progressLabel = !shownProgress
    ? ''
    : shownProgress.phase === 'preparing'
      ? '读取中'
      : shownProgress.phase === 'finalizing'
        ? '收尾中'
        : shownProgress.total > 0
          ? `写入 ${shownProgress.processed}/${shownProgress.total}`
          : '写入中';

  const lastDurationMs = syncState.lastDurationMs ?? input.lastRuntimeDurationMs;
  const rhythmItems = [syncState.lastSyncedAt ? `上次同步 ${formatRelative(syncState.lastSyncedAt)}` : '尚未同步过'];
  if (typeof lastDurationMs === 'number' && lastDurationMs > 0) {
    rhythmItems.push(`用时 ${formatDurationShort(lastDurationMs)}`);
  }
  if (general.scheduledSyncEnabled) {
    const interval = general.syncIntervalMinutes;
    if (syncState.lastSyncedAt) {
      const elapsed = Math.floor((now - new Date(syncState.lastSyncedAt).getTime()) / 60000);
      const remaining = Math.max(0, interval - elapsed);
      rhythmItems.push(remaining > 0 ? `下次约 ${remaining} 分钟后` : '即将自动同步');
    } else {
      rhythmItems.push(`每 ${interval} 分钟自动同步`);
    }
  }

  return {
    layout,
    headline,
    // 云端数字已知且对不上时不翻绿：否则「同步正常 / 一致」会和 142 vs 143 同屏
    conclusionIsAligned: layout !== 'in_sync' || remoteBookmarkCount === undefined || countsAligned,
    statusTone: layout === 'in_sync' ? 'good' : layout === 'connection_error' ? 'bad' : 'warn',
    statusGlyph: layout === 'in_sync' ? '✓' : '!',
    busy,
    headerTitle: busy ? `正在${actionLabel}同步` : headline,
    progressLabel,
    barPercent,
    hasRealProgress: barPercent > 0,
    donePhases,
    // 对比条与差异行同一口径（纯书签），都由本地实时快照 + 差异条目推导，保证数字差 == 待处理差异
    barLocal: summaryLocalCount,
    barRemote: summaryRemoteCount,
    localBookmarkCount,
    differenceLabel,
    diffRows,
    remoteOnlyCount,
    locallyDeletedCount,
    actionLabel,
    primaryActionLabel,
    primaryAction,
    rhythmItems,
    ...(typeof lastDurationMs === 'number' ? { lastDurationMs } : {}),
  };
};
