export interface BackupMetadata {
  id: string;
  timestamp: string;
  bookmarkCount: number;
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
  error?: string;
}
