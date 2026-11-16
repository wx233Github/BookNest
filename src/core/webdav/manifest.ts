import type { SyncManifest, Bookmark } from '../types';
import type { BackupMetadata } from '../types/backup';
import { WebDAVDocumentStore, type WebDAVEncryptionConfig } from './document-store';
import { WebDAVRequestError } from './client';

export const MANIFEST_FILENAME = 'manifest.json';
export const BOOKMARKS_FILENAME = 'bookmarks.json';
export const BACKUPS_DIR = 'backups';

export const selectBackupsForCleanup = (
  backups: Array<{ filename: string; permanent?: boolean }>,
  retention: number,
) => backups.filter((backup) => !backup.permanent).slice(Math.max(0, retention));

export class ManifestManager {
  private client: import('./client').WebDAVClient;
  private documentStore: WebDAVDocumentStore;
  
  constructor(client: import('./client').WebDAVClient, encryption?: WebDAVEncryptionConfig) {
    this.client = client;
    this.documentStore = new WebDAVDocumentStore(client, encryption);
  }

  private isNotFoundError(error: unknown): boolean {
    return error instanceof WebDAVRequestError && error.status === 404;
  }

  /**
   * 读远端文档：404 表示「云端还没有这个文件」，按 fallback 返回；
   * 其余错误照旧记录并抛出，调用方据此区分「未初始化」与「读取失败」。
   */
  private async readOrFallback<T>(label: string, fallback: T, task: () => Promise<T>): Promise<T> {
    try {
      return await task();
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return fallback;
      }

      console.warn(`[ManifestManager] ${label}`, error);
      throw error;
    }
  }

  async loadManifest(): Promise<SyncManifest | null> {
    return this.readOrFallback('加载 manifest 失败:', null, () => this.documentStore.readManifest(MANIFEST_FILENAME));
  }
  
  async saveManifest(manifest: SyncManifest): Promise<void> {
    await this.documentStore.writeManifest(MANIFEST_FILENAME, manifest);
  }
  
  async loadBookmarks(): Promise<Bookmark[] | null> {
    return this.readOrFallback('加载书签快照失败:', null, () => this.documentStore.readBookmarks(BOOKMARKS_FILENAME));
  }
  
  async saveBookmarks(bookmarks: Bookmark[]): Promise<void> {
    await this.documentStore.writeBookmarks(BOOKMARKS_FILENAME, bookmarks);
  }
  
  async listBackups(): Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean }[]> {
    return this.readOrFallback('列出备份失败:', [], async () => {
      const files = await this.client.listFiles(BACKUPS_DIR);
      const listed = files
        .filter(f => f.name.endsWith('.json'))
        .map(async (f) => {
          const backup = await this.documentStore.readBackup(`${BACKUPS_DIR}/${f.name}`, `备份文件 ${f.name}`);
          return {
            filename: f.name,
            createdAt: backup?.metadata.timestamp || f.lastModified || new Date().toISOString(),
            size: f.size,
            permanent: backup?.metadata.permanent === true,
          };
        });
      return (await Promise.all(listed)).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    });
  }
  
  async downloadBackup(filename: string): Promise<Bookmark[]> {
    const backup = await this.documentStore.readBackup(`${BACKUPS_DIR}/${filename}`, `备份文件 ${filename}`);
    if (!backup) {
      throw new Error(`备份文件不存在：${filename}`);
    }

    return backup.bookmarks;
  }
  
  async deleteBackup(filename: string): Promise<void> {
    await this.client.deleteFile(`${BACKUPS_DIR}/${filename}`);
  }
  
  async cleanOldBackups(retention: number): Promise<number> {
    const backups = await this.listBackups();
    const toDelete = selectBackupsForCleanup(backups, retention);
    
    for (const backup of toDelete) {
      await this.deleteBackup(backup.filename);
    }
    
    return toDelete.length;
  }

  async setBackupPermanent(filename: string, permanent: boolean): Promise<void> {
    const path = `${BACKUPS_DIR}/${filename}`;
    const backup = await this.documentStore.readBackup(path, `备份文件 ${filename}`);
    if (!backup) {
      throw new Error(`备份文件不存在：${filename}`);
    }

    await this.documentStore.writeBackup(path, {
      ...backup,
      metadata: { ...backup.metadata, permanent },
    });
  }

  async saveBackup(bookmarks: Bookmark[], metadata: BackupMetadata): Promise<void> {
    await this.client.createDirectory(BACKUPS_DIR);
    const path = `${BACKUPS_DIR}/${metadata.id}.json`;
    await this.documentStore.writeBackup(path, {
      version: '1',
      metadata,
      bookmarks,
    });
  }

  async loadBackup(backupId: string): Promise<Bookmark[] | null> {
    try {
      const filename = backupId.endsWith('.json') ? backupId : `${backupId}.json`;
      const backup = await this.documentStore.readBackup(`${BACKUPS_DIR}/${filename}`, `备份快照 ${backupId}`);
      return backup?.bookmarks ?? null;
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      console.warn('[ManifestManager] 加载备份失败:', error);
      throw error;
    }
  }
}
