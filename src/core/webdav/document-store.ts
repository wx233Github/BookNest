import {
  decodeBackupDocument,
  decodeBookmarksDocument,
  decodeManifestDocument,
  encodeBackupDocument,
  encodeBookmarksDocument,
  encodeManifestDocument,
  type BackupDocument,
} from './document-codec';
import { WebDAVRequestError, type WebDAVClient } from './client';
import type { Bookmark } from '../types/bookmark';
import type { SyncManifest } from '../types/sync';
import { decryptBackupData, encryptBackupData, isEncryptedBackupData } from '@/lib/backup-encryption';

/**
 * 备份列表索引条目：把「列备份要显示/判断的字段」从每份备份文件里提到一个索引文件，
 * 否则列一次备份就要把 N 份完整快照全下载解密一遍。
 */
export type BackupIndexEntry = {
  filename: string;
  createdAt: string;
  permanent?: boolean;
  bookmarkCount?: number;
  folderCount?: number;
};

export interface WebDAVEncryptionConfig {
  enabled: boolean;
  password: string;
}

export class WebDAVDocumentStore {
  constructor(
    private readonly client: WebDAVClient,
    private readonly encryption?: WebDAVEncryptionConfig,
  ) {}

  private isNotFoundError(error: unknown): boolean {
    return error instanceof WebDAVRequestError && error.status === 404;
  }

  private async readContent(path: string): Promise<string> {
    const content = await this.client.downloadFile(path);

    if (!isEncryptedBackupData(content)) {
      return content;
    }

    if (!this.encryption?.password) {
      throw new Error('云端数据已加密，请先设置云端加密密码。');
    }

    return decryptBackupData(content, this.encryption.password);
  }

  private async writeContent(path: string, content: string): Promise<void> {
    const storedContent = this.encryption?.enabled && this.encryption.password
      ? await encryptBackupData(content, this.encryption.password)
      : content;
    await this.client.uploadFile(path, storedContent);
  }

  async readManifest(path: string): Promise<SyncManifest | null> {
    try {
      const content = await this.readContent(path);
      const decoded = decodeManifestDocument(content);

      if (decoded.repaired) {
        console.warn('[WebDAVDocumentStore] 检测到历史 manifest 格式，已自动兼容并准备自愈回写');
        await this.writeManifest(path, decoded.value);
      }

      return decoded.value;
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }

  async writeManifest(path: string, manifest: SyncManifest): Promise<void> {
    await this.writeContent(path, encodeManifestDocument(manifest));
  }

  async readBookmarks(path: string): Promise<Bookmark[] | null> {
    try {
      const content = await this.readContent(path);
      const decoded = decodeBookmarksDocument(content);

      if (decoded.repaired) {
        console.warn('[WebDAVDocumentStore] 检测到历史书签快照格式，已自动兼容并准备自愈回写');
        await this.writeBookmarks(path, decoded.value);
      }

      return decoded.value;
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }

  async writeBookmarks(path: string, bookmarks: Bookmark[]): Promise<void> {
    await this.writeContent(path, encodeBookmarksDocument(bookmarks));
  }

  async readBackup(path: string, label = '备份快照'): Promise<BackupDocument | null> {
    try {
      const content = await this.readContent(path);
      const decoded = decodeBackupDocument(content, label);

      if (decoded.repaired) {
        console.warn('[WebDAVDocumentStore] 检测到历史备份格式，已自动兼容并准备自愈回写');
        await this.writeBackup(path, decoded.value);
      }

      return decoded.value;
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }

  async writeBackup(path: string, backup: BackupDocument): Promise<void> {
    await this.writeContent(path, encodeBackupDocument(backup));
  }

  /** 索引是缓存：读不出来（缺失、损坏、网络错）统一当没有，由调用方回填重建 */
  async readBackupIndex(path: string): Promise<BackupIndexEntry[] | null> {
    try {
      const parsed = JSON.parse(await this.readContent(path)) as { entries?: BackupIndexEntry[] };
      if (!Array.isArray(parsed.entries)) return null;
      return parsed.entries.filter((entry) => typeof entry?.filename === 'string');
    } catch {
      return null;
    }
  }

  async writeBackupIndex(path: string, entries: BackupIndexEntry[]): Promise<void> {
    await this.writeContent(path, JSON.stringify({ version: '1', entries }));
  }
}
