import type { Bookmark, BookmarkBindingState } from '../types/bookmark';
import type { StorageAdapter } from '../adapters/storage';
import type { BookmarkAdapter } from '../adapters/bookmark';
import type { BackupMetadata, BackupResult } from '../types/backup';
import { ManifestManager } from '../webdav/manifest';
import {
  buildBookmarkMatchSignature,
  buildFolderIndex,
  buildLocalBookmarkSnapshot,
  ensureFolderPath,
  isFolderBookmark,
  isLeafBookmark,
  normalizeRemoteBookmarks,
  normalizeBookmarkBindingState,
} from './bookmark-sync-utils';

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

  async restoreBackup(filename: string): Promise<BackupResult> {
    try {
      const bookmarks = await this.manifestManager.loadBackup(filename.replace(/\.json$/, ''));
      if (!bookmarks) {
        return { success: false, error: '备份数据未找到' };
      }

      await this.applyBookmarksToLocal(normalizeRemoteBookmarks(bookmarks));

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

  private async applyBookmarksToLocal(bookmarks: Bookmark[]): Promise<void> {
    const existing = await this.bookmarkAdapter.getTree();
    const existingBindings = normalizeBookmarkBindingState(await this.storage.getLocalBookmarks());
    const snapshot = buildLocalBookmarkSnapshot(existing, existingBindings as unknown as Record<string, unknown>, 'chrome');
    const folderIndex = buildFolderIndex(existing);
    const localByStableId = new Map(snapshot.bookmarks.map((bookmark) => [bookmark.id, bookmark]));
    const localBySignature = new Map<string, Bookmark[]>();
    const nextBindings: BookmarkBindingState = {
      version: snapshot.bindings.version,
      byLocalId: { ...snapshot.bindings.byLocalId },
      byStableId: { ...snapshot.bindings.byStableId },
    };

    for (const bookmark of snapshot.bookmarks) {
      if (isFolderBookmark(bookmark)) {
        continue;
      }

      const signature = buildBookmarkMatchSignature(bookmark);
      const items = localBySignature.get(signature) ?? [];
      items.push(bookmark);
      localBySignature.set(signature, items);
    }

    const sortedBookmarks = [...bookmarks].sort((a, b) => {
      if (isFolderBookmark(a) && isLeafBookmark(b)) return -1;
      if (isLeafBookmark(a) && isFolderBookmark(b)) return 1;
      const aDepth = a.parentPath?.length ?? 0;
      const bDepth = b.parentPath?.length ?? 0;
      return aDepth - bDepth;
    });

    for (const bookmark of sortedBookmarks) {
      let localBookmark = localByStableId.get(bookmark.id);

      if (!localBookmark && isLeafBookmark(bookmark)) {
        const candidates = localBySignature.get(buildBookmarkMatchSignature(bookmark)) ?? [];
        if (candidates.length === 1) {
          localBookmark = candidates[0];
          nextBindings.byStableId[bookmark.id] = localBookmark.localId || localBookmark.id;
          nextBindings.byLocalId[localBookmark.localId || localBookmark.id] = bookmark.id;
        }
      }

      const targetParentId = await ensureFolderPath(
        this.bookmarkAdapter,
        folderIndex,
        bookmark.root ?? 'other',
        bookmark.parentPath ?? [],
      );

      if (isFolderBookmark(bookmark)) {
        const ensuredFolderId = await ensureFolderPath(
          this.bookmarkAdapter,
          folderIndex,
          bookmark.root ?? 'other',
          [...(bookmark.parentPath ?? []), bookmark.title],
        );

        if (ensuredFolderId) {
          nextBindings.byStableId[bookmark.id] = ensuredFolderId;
          nextBindings.byLocalId[ensuredFolderId] = bookmark.id;
        }
        continue;
      }

      if (localBookmark?.localId) {
        await this.bookmarkAdapter.updateBookmark(localBookmark.localId, {
          title: bookmark.title,
          url: bookmark.url,
        });

        if (targetParentId && targetParentId !== localBookmark.parentId) {
          await this.bookmarkAdapter.moveBookmark(localBookmark.localId, targetParentId);
        }

        nextBindings.byStableId[bookmark.id] = localBookmark.localId;
        nextBindings.byLocalId[localBookmark.localId] = bookmark.id;
      } else {
        const created = await this.bookmarkAdapter.createBookmark({
          title: bookmark.title,
          url: bookmark.url,
          parentId: targetParentId,
        });
        nextBindings.byStableId[bookmark.id] = created.id;
        nextBindings.byLocalId[created.id] = bookmark.id;
      }
    }

    await this.storage.setLocalBookmarks(nextBindings as unknown as Record<string, unknown>);
  }
}
