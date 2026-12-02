import type { SyncManifest, Bookmark } from '../types';
import type { BackupMetadata } from '../types/backup';
import { WebDAVDocumentStore, type WebDAVEncryptionConfig } from './document-store';
import { WebDAVRequestError } from './client';

export const MANIFEST_FILENAME = 'manifest.json';
export const BOOKMARKS_FILENAME = 'bookmarks.json';
export const BACKUPS_DIR = 'backups';
/** 备份目录内的列表索引：存在它就不必为列备份下载每一份快照 */
export const BACKUP_INDEX_FILENAME = 'index.json';
const BACKUP_INDEX_PATH = `${BACKUPS_DIR}/${BACKUP_INDEX_FILENAME}`;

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
  
  async listBackups(): Promise<{ filename: string; createdAt: string; size?: number; permanent?: boolean; bookmarkCount?: number; folderCount?: number }[]> {
    return this.readOrFallback('列出备份失败:', [], async () => {
      const files = (await this.client.listFiles(BACKUPS_DIR))
        .filter((file) => file.name.endsWith('.json') && file.name !== BACKUP_INDEX_FILENAME);
      const entries = new Map(
        (((await this.documentStore.readBackupIndex(BACKUP_INDEX_PATH)) ?? [])).map((entry) => [entry.filename, entry]),
      );
      let dirty = false;

      // 索引里没有的文件（老版本备份、别的设备写的）读一次补齐，之后就只读索引不再下载快照
      for (const file of files) {
        if (entries.has(file.name)) continue;

        const backup = await this.documentStore.readBackup(`${BACKUPS_DIR}/${file.name}`, `备份文件 ${file.name}`);
        if (!backup) continue;

        entries.set(file.name, {
          filename: file.name,
          createdAt: backup.metadata.timestamp || file.lastModified || new Date().toISOString(),
          permanent: backup.metadata.permanent === true,
          bookmarkCount: backup.metadata.bookmarkCount,
          folderCount: backup.metadata.folderCount,
        });
        dirty = true;
      }

      // 索引里有、云端已经没了的条目顺手清掉
      const existing = new Set(files.map((file) => file.name));
      for (const filename of [...entries.keys()]) {
        if (existing.has(filename)) continue;
        entries.delete(filename);
        dirty = true;
      }

      const sizeByFilename = new Map(files.map((file) => [file.name, file.size]));
      const list = [...entries.values()]
        .map((entry) => ({ ...entry, size: sizeByFilename.get(entry.filename) }))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      if (dirty) {
        await this.writeBackupIndex(list);
      }

      return list;
    });
  }

  /** 索引只是缓存：写失败不影响备份本身，下次列备份回填即可 */
  private async writeBackupIndex(entries: Array<{ filename: string; createdAt: string; permanent?: boolean; bookmarkCount?: number; folderCount?: number }>): Promise<void> {
    try {
      await this.documentStore.writeBackupIndex(BACKUP_INDEX_PATH, entries.map((entry) => ({
        filename: entry.filename,
        createdAt: entry.createdAt,
        permanent: entry.permanent,
        bookmarkCount: entry.bookmarkCount,
        folderCount: entry.folderCount,
      })));
    } catch (error) {
      console.warn('[ManifestManager] 写入备份索引失败:', error);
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

    const index = await this.documentStore.readBackupIndex(BACKUP_INDEX_PATH);
    if (index?.some((entry) => entry.filename === filename)) {
      await this.writeBackupIndex(index.filter((entry) => entry.filename !== filename));
    }
  }
  
  async cleanOldBackups(retention: number): Promise<number> {
    const backups = await this.listBackups();
    const toDelete = selectBackupsForCleanup(backups, retention);
    if (toDelete.length === 0) {
      return 0;
    }

    // 逐个删文件后一次性回写索引：每删一份就改一次索引会把请求数又堆回去
    const deleted = new Set(toDelete.map((backup) => backup.filename));
    for (const filename of deleted) {
      await this.client.deleteFile(`${BACKUPS_DIR}/${filename}`);
    }
    await this.writeBackupIndex(backups.filter((backup) => !deleted.has(backup.filename)));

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

    const index = await this.documentStore.readBackupIndex(BACKUP_INDEX_PATH);
    if (index?.some((entry) => entry.filename === filename)) {
      await this.writeBackupIndex(index.map((entry) => (entry.filename === filename ? { ...entry, permanent } : entry)));
    }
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
