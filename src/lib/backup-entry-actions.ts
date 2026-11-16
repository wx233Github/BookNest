import { extensionActionMessages } from '@/lib/app-config';
import { getBackupActionUnavailableMessage, resolveDeleteBackupOutcome, resolveRestoreBackupOutcome } from '@/lib/backup-actions';
import { mapBackupListToDashboard, resolveCreateBackupOutcome } from '@/lib/backup-payload';
import type { BackupManager } from '@/core/services';
import type { SyncProgress } from '@/core/types/sync';
import type { DashboardData } from '@/lib/dashboard-types';

type LoggedError = Error & { alreadyLogged?: boolean };

const markLoggedError = (message?: string) => {
  const error = new Error(message) as LoggedError;
  error.alreadyLogged = true;
  return error;
};

const pushOutcomeLog = async (
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>,
  outcome: { ok: boolean; logMessage: string; logLevel: DashboardData['logs'][number]['level']; errorMessage?: string }
) => {
  try {
    await pushLog(outcome.logMessage, outcome.logLevel);
  } catch {
    if (outcome.ok) {
      return;
    }
  }

  if (!outcome.ok) {
    throw markLoggedError(outcome.errorMessage);
  }
};

export const createBackupEntryActions = (deps: {
  getBackupManager: () => Pick<BackupManager, 'createBackup' | 'restoreBackup' | 'deleteBackup' | 'listBackups'> & Partial<Pick<BackupManager, 'setBackupPermanent'>> | null;
  getDashboard?: () => DashboardData;
  setDashboard?: (dashboard: DashboardData) => void;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>;
}) => {
  const syncBackupsSnapshot = async (backupManager: Pick<BackupManager, 'listBackups'>) => {
    if (!deps.getDashboard || !deps.setDashboard) {
      return;
    }

    try {
      const backups = mapBackupListToDashboard(await backupManager.listBackups());
      deps.setDashboard({
        ...deps.getDashboard(),
        backups,
      });
    } catch {
      // 刷新备份列表失败不影响主流程
    }
  };

  return {
    createBackup: async () => {
      const backupManager = deps.getBackupManager();
      if (!backupManager) {
        throw new Error(getBackupActionUnavailableMessage('backup'));
      }

      try {
        const result = await backupManager.createBackup('手动备份');
        const outcome = resolveCreateBackupOutcome(result, extensionActionMessages.createdBackup);
        if (outcome.ok) {
          await syncBackupsSnapshot(backupManager);
        }
        await pushOutcomeLog(deps.pushLog, outcome);
      } catch (error) {
        if (!(error instanceof Error && (error as LoggedError).alreadyLogged)) {
          await deps.pushLog(`备份失败: ${error}`, 'error');
        }
        throw error;
      }
    },
    restoreBackup: async (filename: string, onProgress?: (progress: SyncProgress) => void) => {
      const backupManager = deps.getBackupManager();
      if (!backupManager) {
        throw new Error(getBackupActionUnavailableMessage('restore'));
      }

      try {
        const result = await backupManager.restoreBackup(filename, onProgress);
        const outcome = resolveRestoreBackupOutcome(result, extensionActionMessages.restoredBackup);
        await pushOutcomeLog(deps.pushLog, outcome);
      } catch (error) {
        if (!(error instanceof Error && (error as LoggedError).alreadyLogged)) {
          await deps.pushLog(`恢复失败: ${error}`, 'error');
        }
        throw error;
      }
    },
    deleteBackup: async (filename: string) => {
      const backupManager = deps.getBackupManager();
      if (!backupManager) {
        throw new Error(getBackupActionUnavailableMessage('delete'));
      }

      try {
        const success = await backupManager.deleteBackup(filename);
        const outcome = resolveDeleteBackupOutcome(success);
        if (outcome.ok) {
          await syncBackupsSnapshot(backupManager);
        }
        await pushOutcomeLog(deps.pushLog, outcome);
      } catch (error) {
        if (!(error instanceof Error && (error as LoggedError).alreadyLogged)) {
          await deps.pushLog(`删除失败: ${error}`, 'error');
        }
        throw error;
      }
    },
    setBackupPermanent: async (filename: string, permanent: boolean) => {
      const backupManager = deps.getBackupManager();
      if (!backupManager) {
        throw new Error(getBackupActionUnavailableMessage('backup'));
      }

      if (!backupManager.setBackupPermanent) {
        throw new Error('当前版本不支持永久保留备份');
      }
      const success = await backupManager.setBackupPermanent(filename, permanent);
      if (!success) {
        throw new Error('更新备份保留状态失败');
      }
      await syncBackupsSnapshot(backupManager);
    },
    listBackups: async () => {
      const backupManager = deps.getBackupManager();
      if (!backupManager) {
        throw new Error('当前版本的备份依赖云同步，请先完成 WebDAV 配置');
      }

      return backupManager.listBackups();
    },
  };
};
