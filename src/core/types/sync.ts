import type { Bookmark } from './bookmark';
import type { DeviceInfo, SyncStatus } from './platform';

export type CompareStatus = 'in_sync' | 'remote_ahead' | 'local_ahead' | 'conflict' | 'remote_missing' | 'not_configured' | 'remote_error';

export interface CompareResult {
  status: CompareStatus;
  localCount: number;
  remoteCount: number;
  differences: DiffItem[];
}

export type DiffType = 'added' | 'modified' | 'deleted';

export interface DiffItem {
  type: DiffType;
  bookmark: Bookmark;
  localVersion?: Bookmark;
  remoteVersion?: Bookmark;
  summary?: string;
}

export type ConflictType = 'both_modified' | 'deleted_remote' | 'deleted_local' | 'moved_different_folder' | 'folder_modified';

export interface SyncConflict {
  id: string;
  conflictType: ConflictType;
  localBookmark: Bookmark;
  remoteBookmark: Bookmark;
  resolvedAt?: string;
}

export type ConflictResolutionAction = 'keep_local' | 'keep_remote' | 'merge' | 'ask_user';

export interface ConflictResolution {
  bookmarkId: string;
  action: ConflictResolutionAction;
  resolvedBookmark?: Bookmark;
}

export interface SyncManifest {
  version: string;
  schemaVersion?: 'v1' | 'v2';
  lastModified: string;
  deviceId: string;
  devices: DeviceInfo[];
  bookmarkCount: number;
  checksum: string;
}

export interface SyncState {
  status: SyncStatus;
  compare: CompareResult;
  pendingConflicts: SyncConflict[];
  resolvedConflicts: ConflictResolution[];
}

export type SyncDirection = 'push' | 'pull' | 'sync';

export interface SyncProgress {
  phase: 'preparing' | 'processing' | 'finalizing';
  processed: number;
  total: number;
}

export interface SyncResult {
  success: boolean;
  pushed: number;
  pulled: number;
  conflicts: SyncConflict[];
  errors?: string[];
  progress?: SyncProgress;
}
