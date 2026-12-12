export interface BackupMetadata {
  id: string;
  timestamp: string;
  bookmarkCount: number;
  folderCount?: number;
  checksum: string;
  deviceId: string;
  label?: string;
  encrypted?: boolean;
  uploadedAt?: string;
  permanent?: boolean;
}

export interface BackupResult {
  success: boolean;
  backupId?: string;
  /** 本次恢复写入本地的条目数，供日志说明「恢复了多少」 */
  bookmarkCount?: number;
  error?: string;
}
