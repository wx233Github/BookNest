export type Platform = 'chrome' | 'firefox' | 'safari' | 'android' | 'ios' | 'web';

export interface DeviceInfo {
  id: string;
  name: string;
  platform: Platform;
  lastSync: string;
  version: string;
}

export interface SyncStatus {
  status: 'idle' | 'syncing' | 'error';
  lastSyncedAt: string | null;
  error?: string;
}
