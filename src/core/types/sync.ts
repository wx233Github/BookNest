import type { Bookmark } from './bookmark';
import type { DeviceInfo, SyncStatus } from './platform';

export type CompareStatus = 'in_sync' | 'remote_ahead' | 'local_ahead' | 'conflict' | 'remote_missing' | 'not_configured' | 'remote_error';

export interface CompareResult {
  status: CompareStatus;
  /** 本地节点总数（含文件夹） */
  localCount: number;
  /** 云端节点总数（含文件夹） */
  remoteCount: number;
  /** 本地纯书签数（不含文件夹），用于展示口径与本地统计一致 */
  localBookmarkCount?: number;
  /** 云端纯书签数（不含文件夹），用于展示口径与本地统计一致 */
  remoteBookmarkCount?: number;
  differences: DiffItem[];
  /** 本次比对顺带读到的云端 manifest，供展示层复用，避免再发一次 WebDAV 请求 */
  remoteManifest?: SyncManifest | null;
}

export type DiffType = 'added' | 'modified' | 'deleted';

export interface DiffItem {
  type: DiffType;
  bookmark: Bookmark;
  localVersion?: Bookmark;
  remoteVersion?: Bookmark;
  summary?: string;
  /** 该差异是「本地删除了、云端仍保留」的条目（基于上次同步基线判断） */
  deletedLocally?: boolean;
  /**
   * 这条差异是哪一侧改的（基于上次同步基线判断）：
   * - local：只有本地变了（新增 / 本地删除 / 本地修改）→ 方向应是「上传」
   * - remote：只有云端变了 → 方向应是「下载」
   * - both：两侧都变了 → 才需要「合并」
   * 目前主要用于「已修改」类型的判定；新增/删除用 type + deletedLocally 已能表达。
   */
  side?: 'local' | 'remote' | 'both';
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

/** 一个方向上的改动构成 */
export interface SyncDirectionChanges {
  added: number;
  modified: number;
  deleted: number;
}

/**
 * 本次同步真实做了什么。
 *
 * 必须按方向分开记：本地新增要传到云端、云端新增要落到本地，两者都叫「新增」，
 * 混成一个数之后日志读不出这次到底是往上传还是往下拉。
 */
export interface SyncChangeSummary {
  /** 写到云端的改动 */
  uploaded: SyncDirectionChanges;
  /** 落到本地的改动 */
  downloaded: SyncDirectionChanges;
}

export interface SyncResult {
  success: boolean;
  pushed: number;
  pulled: number;
  conflicts: SyncConflict[];
  summary?: SyncChangeSummary;
  /** 本次写入后的纯书签总数（不含文件夹）：同步成功即两端一致，界面用它替代可能过期的快照计数 */
  bookmarkCount?: number;
  errors?: string[];
  progress?: SyncProgress;
}
