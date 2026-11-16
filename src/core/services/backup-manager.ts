import type { Bookmark } from '../types/bookmark';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import type { BackupMetadata, BackupResult } from '../types/backup';
import type { SyncProgress } from '../types/sync';
import { ManifestManager } from '../webdav/manifest';
import {
  buildLocalBookmarkSnapshot,
  normalizeRemoteBookmarks,
} from './bookmark-sync-utils';
import { applySnapshotToLocal } from './bookmark-snapshot-apply';

export class BackupManager {
  private storage: StorageAdapter;
  private bookmarkAdapter: BookmarkAdapter;
  private manifestManager: ManifestManager;
  private deviceId: string;

  constructor(
    storage: StorageAdapter,
    bookmarkAdapter: BookmarkAdapter,
    manifestManager: ManifestManager
  ) {
    this.storage = storage;
    this.bookmarkAdapter = bookmarkAdapter;
    this.manifestManager = manifestManager;
    this.deviceId = '';
  }

  async initialize(): Promise<void> {
    this.deviceId = await this.storage.getDeviceId();
  }

  async createBackup(label?: string): Promise<BackupResult> {
    try {
      const bookmarks = await this.getAllBookmarks();
      const checksum = this.calculateChecksum(bookmarks);
      const backupId = `backup_${Date.now()}`;
      const metadata: BackupMetadata = {
        id: backupId,
        timestamp: new Date().toISOString(),
        bookmarkCount: bookmarks.length,
        checksum,
        deviceId: this.deviceId,
        label,
        encrypted: false,
      };

      await this.manifestManager.saveBackup(bookmarks, metadata);
      const settings = await this.storage.getSettings();
      const retention = settings?.webdav?.snapshotRetention;
      if (typeof retention === 'number' && retention > 0) {
        await this.manifestManager.cleanOldBackups(retention);
      }

      return { success: true, backupId };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * 从云端备份恢复本地书签。
   *
   * @param filename 备份文件名（带 .json 后缀）
   * @param onProgress 分批落盘进度回调，条数多时供界面显示「已恢复 N / M」
   */
  async restoreBackup(
    filename: string,
    onProgress?: (progress: SyncProgress) => void
  ): Promise<BackupResult> {
    try {
      const bookmarks = await this.manifestManager.loadBackup(filename.replace(/\.json$/, ''));
      if (!bookmarks) {
        return { success: false, error: '备份数据未找到' };
      }

      await this.applyBookmarksToLocal(normalizeRemoteBookmarks(bookmarks), onProgress);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async deleteBackup(filename: string): Promise<boolean> {
    try {
      await this.manifestManager.deleteBackup(filename);
      return true;
    } catch (error) {
      console.error('[BackupManager] 删除备份失败:', error);
      return false;
    }
  }

  async listBackups(): Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean }[]> {
    return this.manifestManager.listBackups();
  }

  async setBackupPermanent(filename: string, permanent: boolean): Promise<boolean> {
    try {
      await this.manifestManager.setBackupPermanent(filename, permanent);
      return true;
    } catch (error) {
      console.error('[BackupManager] 更新备份保留状态失败:', error);
      return false;
    }
  }

  private async getAllBookmarks(): Promise<Bookmark[]> {
    const tree = await this.bookmarkAdapter.getTree();
    const snapshot = buildLocalBookmarkSnapshot(tree, await this.storage.getLocalBookmarks(), 'chrome');
    await this.storage.setLocalBookmarks(snapshot.bindings as unknown as Record<string, unknown>);
    return snapshot.bookmarks;
  }

  private calculateChecksum(bookmarks: Bookmark[]): string {
    const content = JSON.stringify(bookmarks);
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
  }

  private async applyBookmarksToLocal(
    bookmarks: Bookmark[],
    onProgress?: (progress: SyncProgress) => void
  ): Promise<void> {
    await applySnapshotToLocal({
      bookmarkAdapter: this.bookmarkAdapter,
      storage: this.storage,
      bookmarks,
      onProgress,
    });
  }
}
