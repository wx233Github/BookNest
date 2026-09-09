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
}
