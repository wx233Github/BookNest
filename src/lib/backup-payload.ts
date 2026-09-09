import type { BackupResult } from '@/core/types/backup';
import type { DashboardData } from '@/lib/dashboard-types';

export const mapBackupListToDashboard = (
  backups: { filename: string; createdAt: string; size?: number; permanent?: boolean }[]
): DashboardData['backups'] =>
  backups.map((f) => ({
    id: f.filename,
    createdAt: f.createdAt,
    size: f.size,
    ...(f.permanent === undefined ? {} : { permanent: f.permanent }),
  }));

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
