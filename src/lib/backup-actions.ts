import { extensionActionMessages, formatMessage } from '@/lib/app-config';

type BackupActionKind = 'backup' | 'restore' | 'delete';

export const getBackupActionUnavailableMessage = (action: BackupActionKind) =>
  action === 'backup'
    ? '当前版本的备份依赖云同步，请先完成 WebDAV 配置'
    : action === 'restore'
      ? '当前版本的备份恢复依赖云同步，请先完成 WebDAV 配置'
      : '当前版本的备份删除依赖云同步，请先完成 WebDAV 配置';

export const resolveRestoreBackupOutcome = (
  result: { success: boolean; error?: string; bookmarkCount?: number },
  filename: string
): {
  ok: boolean;
  logLevel: 'warning' | 'error';
  logMessage: string;
  errorMessage?: string;
} => {
  if (result.success) {
    // 恢复是覆盖本地：说清恢复的是哪份快照、恢复进来多少条，否则「已恢复备份」等于没说
    const restored = formatMessage(extensionActionMessages.restoredBackup, { reason: filename });
    const count = typeof result.bookmarkCount === 'number' ? `（共 ${result.bookmarkCount} 项书签）` : '';
    return {
      ok: true,
      logLevel: 'warning',
      logMessage: `${restored}${count}`,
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
  success: boolean,
  filename: string
): {
  ok: boolean;
  logLevel: 'warning' | 'error';
  logMessage: string;
  errorMessage?: string;
} => {
  // 运行时文案可能自带结尾标点（如「删除了一个备份快照。」），
  // 无脑拼「：」会出现「。：文件名」；只在文案没以标点收尾时补分隔符。
  const template = extensionActionMessages.deletedBackup;
  const separator = /[：:。.!！?？]$/.test(template) ? '' : '：';
  return success
    ? {
      ok: true,
      logLevel: 'warning',
      logMessage: `${template}${separator}${filename}`,
    }
    : {
      ok: false,
      logLevel: 'error',
      logMessage: '删除失败: 无法删除备份',
      errorMessage: '无法删除备份',
    };
};
