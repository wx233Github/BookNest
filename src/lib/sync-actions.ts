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
  options?: { conflictsCount?: number }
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
  return {
    compareStatus: 'in_sync',
    logLevel: conflictsCount > 0 ? 'warning' : 'info',
    logMessage: `已执行合并同步，处理 ${conflictsCount} 项冲突`,
  };
};
