import { extensionActionMessages } from '@/lib/app-config';
import { describeError } from '@/lib/logs';
import type { DashboardData } from '@/lib/dashboard-types';
import type { SyncChangeSummary, SyncDirectionChanges } from '@/core/types/sync';

type SyncActionKind = 'push' | 'pull' | 'merge';

export const getSyncActionUnavailableMessage = (action: SyncActionKind) =>
  action === 'push'
    ? '同步失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接'
    : action === 'pull'
      ? '拉取失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接'
      : '合并失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接';

export const resolveSyncActionFailureMessage = (action: SyncActionKind, error: unknown) => {
  const detail = describeError(error);
  return action === 'push'
    ? `同步失败: ${detail}`
    : action === 'pull'
      ? `拉取失败: ${detail}`
      : `合并同步失败: ${detail}`;
};

const KIND_LABELS = { added: '新增', modified: '更新', deleted: '删除' } as const;
const KINDS = ['added', 'modified', 'deleted'] as const;

/** 往一句话后面补一段说明；句子本身已经以括号收尾时改用「·」，避免连续两层括号 */
const appendTail = (message: string, tail: string): string =>
  message.endsWith('）') ? `${message} · ${tail}` : `${message}（${tail}）`;

/**
 * 把「共 N 项书签」拼到一句话后面。
 *
 * 这个数字是快照规模，不是本次改动数：以前直接写「共 167 项」，读起来像改了 167 条。
 */
export const appendSnapshotCount = (message: string, count?: number): string =>
  typeof count === 'number' ? appendTail(message, `共 ${count} 项书签`) : message;

const totalOf = (changes: SyncDirectionChanges) => changes.added + changes.modified + changes.deleted;

/** 明细列表：`新增 10 项、更新 2 项`，只列非零项 */
const describeKinds = (changes: SyncDirectionChanges): string =>
  KINDS.filter((kind) => changes[kind] > 0)
    .map((kind) => `${KIND_LABELS[kind]} ${changes[kind]} 项`)
    .join('、');

/**
 * 一个方向的概括：`上传 12 项（新增 10、更新 2）`。
 * 只有一种改动时省略括号，避免 `上传 12 项（新增 12）` 这种复读。
 */
const describeDirection = (label: string, changes: SyncDirectionChanges): string => {
  const total = totalOf(changes);
  if (total === 0) return '';
  const kinds = KINDS.filter((kind) => changes[kind] > 0);
  if (kinds.length === 1) return `${label} ${total} 项`;
  return `${label} ${total} 项（${kinds.map((kind) => `${KIND_LABELS[kind]} ${changes[kind]}`).join('、')}）`;
};

export const resolveSyncActionSuccess = (
  action: SyncActionKind,
  options?: { conflictsCount?: number; summary?: SyncChangeSummary }
): {
  compareStatus: DashboardData['compare']['status'];
  logLevel: 'info' | 'warning';
  logMessage: string;
} => {
  const conflictsCount = options?.conflictsCount ?? 0;
  const summary = options?.summary;

  if (action === 'push') {
    const detail = summary ? describeKinds(summary.uploaded) : '';
    return {
      compareStatus: 'in_sync',
      logLevel: 'info',
      logMessage: detail ? `${extensionActionMessages.syncedToCloud}：${detail}` : extensionActionMessages.syncedToCloud,
    };
  }

  if (action === 'pull') {
    const detail = summary ? describeKinds(summary.downloaded) : '';
    return {
      compareStatus: 'in_sync',
      logLevel: 'info',
      logMessage: detail ? `${extensionActionMessages.pulledFromCloud}：${detail}` : extensionActionMessages.pulledFromCloud,
    };
  }

  // 只说「共 167 项」等于什么都没说；只说「新增 20 项」又分不清是上传还是下载。
  // 两个方向各报一句，改动构成装在括号里，翻日志才知道这次到底动了哪边。
  const directions = summary
    ? [describeDirection('上传', summary.uploaded), describeDirection('下载', summary.downloaded)].filter(Boolean)
    : [];

  const merged = directions.length > 0 ? `已合并同步：${directions.join('、')}` : '';
  const conflictNote = conflictsCount > 0 ? `其中 ${conflictsCount} 项冲突按本地保留` : '';

  return {
    compareStatus: 'in_sync',
    logLevel: conflictsCount > 0 ? 'warning' : 'info',
    logMessage: merged
      ? conflictNote ? appendTail(merged, conflictNote) : merged
      : conflictsCount > 0
        ? `已执行合并同步，处理 ${conflictsCount} 项冲突`
        : '两端已一致，本次没有改动',
  };
};
