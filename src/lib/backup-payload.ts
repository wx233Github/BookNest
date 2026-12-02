import type { BackupResult } from '@/core/types/backup';

export const resolveCreateBackupOutcome = (
  result: BackupResult,
  successMessage: string
): {
  ok: boolean;
  logLevel: 'info' | 'error';
  logMessage: string;
  errorMessage?: string;
} => {
  if (result.success) {
    return {
      ok: true,
      logLevel: 'info',
      logMessage: successMessage,
    };
  }

  const errorMessage = result.error || '备份失败';
  return {
    ok: false,
    logLevel: 'error',
    logMessage: `备份失败: ${errorMessage}`,
    errorMessage,
  };
};
