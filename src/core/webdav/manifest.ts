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
  
  async loadManifest(): Promise<SyncManifest | null> {
    try {
      return await this.documentStore.readManifest(MANIFEST_FILENAME);
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      console.warn('[ManifestManager] 加载 manifest 失败:', error);
      throw error;
    }
  }
  
  async saveManifest(manifest: SyncManifest): Promise<void> {
    await this.documentStore.writeManifest(MANIFEST_FILENAME, manifest);
  }
  
  async loadBookmarks(): Promise<Bookmark[] | null> {
    try {
      return await this.documentStore.readBookmarks(BOOKMARKS_FILENAME);
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      console.warn('[ManifestManager] 加载书签快照失败:', error);
      throw error;
    }
  }
  
  async saveBookmarks(bookmarks: Bookmark[]): Promise<void> {
    await this.documentStore.writeBookmarks(BOOKMARKS_FILENAME, bookmarks);
  }
  
  async createBackup(bookmarks: Bookmark[], deviceId: string, reason?: string): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${timestamp}_${reason || 'backup'}.json`;
    const path = `${BACKUPS_DIR}/${filename}`;
    
    await this.client.createDirectory(BACKUPS_DIR);
    await this.documentStore.writeBackup(path, {
      version: '1',
      metadata: {
        id: filename,
        timestamp: new Date().toISOString(),
        bookmarkCount: bookmarks.length,
        checksum: '',
        deviceId,
        label: reason,
      },
      bookmarks,
    });
    
    return filename;
  }
  
  async listBackups(): Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean }[]> {
    try {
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
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return [];
      }

      console.warn('[ManifestManager] 列出备份失败:', error);
      throw error;
    }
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
