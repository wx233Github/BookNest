import { extensionActionMessages } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';

type SyncActionKind = 'push' | 'pull' | 'merge';

export const getSyncActionUnavailableMessage = (action: SyncActionKind) =>
  action === 'push'
    ? '同步失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接'
    : action === 'pull'
      ? '拉取失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接'
      : '合并失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接';

export const resolveSyncActionFailureMessage = (action: SyncActionKind, error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  return action === 'push'
    ? `同步失败: ${detail}`
    : action === 'pull'
      ? `拉取失败: ${detail}`
      : `合并同步失败: ${detail}`;
};

export const resolveSyncActionSuccess = (
  action: SyncActionKind,
  options?: { conflictsCount?: number; summary?: { added: number; modified: number; deleted: number } }
): {
  compareStatus: DashboardData['compare']['status'];
  logLevel: 'info' | 'warning';
  logMessage: string;
} => {
  if (action === 'push') {
    return {
      compareStatus: 'in_sync',
      logLevel: 'info',
      logMessage: extensionActionMessages.syncedToCloud,
    };
  }

  if (action === 'pull') {
    return {
      compareStatus: 'in_sync',
      logLevel: 'info',
      logMessage: extensionActionMessages.pulledFromCloud,
    };
  }

  const conflictsCount = options?.conflictsCount ?? 0;
  const summary = options?.summary;
  // 只说「共 167 项」等于什么都没说：把新增/更新/删除摊开，翻日志才知道这次动了什么
  const changes = summary
    ? [
        summary.added > 0 ? `新增 ${summary.added} 项` : '',
        summary.modified > 0 ? `更新 ${summary.modified} 项` : '',
        summary.deleted > 0 ? `删除 ${summary.deleted} 项` : '',
      ].filter(Boolean)
    : [];

  return {
    compareStatus: 'in_sync',
    logLevel: conflictsCount > 0 ? 'warning' : 'info',
    logMessage: changes.length > 0
      ? `已合并同步：${changes.join('、')}${conflictsCount > 0 ? `（其中 ${conflictsCount} 项冲突按本地保留）` : ''}`
      : conflictsCount > 0
        ? `已执行合并同步，处理 ${conflictsCount} 项冲突`
        : '两端已一致，本次没有改动',
  };
};
