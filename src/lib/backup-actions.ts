type BackupActionKind = 'backup' | 'restore' | 'delete';

export const getBackupActionUnavailableMessage = (action: BackupActionKind) =>
  action === 'backup'
    ? '当前版本的备份依赖云同步，请先完成 WebDAV 配置'
    : action === 'restore'
      ? '当前版本的备份恢复依赖云同步，请先完成 WebDAV 配置'
      : '当前版本的备份删除依赖云同步，请先完成 WebDAV 配置';

export const resolveRestoreBackupOutcome = (
  result: { success: boolean; error?: string },
  _restoredBackupTemplate: string
): {
  ok: boolean;
  logLevel: 'warning' | 'error';
  logMessage: string;
  errorMessage?: string;
} => {
  if (result.success) {
    return {
      ok: true,
      logLevel: 'warning',
      logMessage: '已恢复备份',
    };
  }

  const errorMessage = result.error || '恢复失败';
  return {
    ok: false,
    logLevel: 'error',
    logMessage: `恢复失败: ${errorMessage}`,
    errorMessage,
  };
};

export const resolveDeleteBackupOutcome = (
  success: boolean
): {
  ok: boolean;
  logLevel: 'warning' | 'error';
  logMessage: string;
  errorMessage?: string;
} => success
  ? {
      ok: true,
      logLevel: 'warning',
      logMessage: '删除了一个备份快照',
    }
  : {
      ok: false,
      logLevel: 'error',
      logMessage: '删除失败: 无法删除备份',
      errorMessage: '无法删除备份',
    };
