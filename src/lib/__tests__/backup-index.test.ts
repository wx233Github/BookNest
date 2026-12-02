import test from 'node:test';
import assert from 'node:assert/strict';

import { ManifestManager, BACKUPS_DIR } from '@/core/webdav/manifest';
import { WebDAVRequestError } from '@/core/webdav/client';

/** 内存版 WebDAV：只需覆盖备份目录用到的几个动作，并记录下载次数 */
const createClient = () => {
  const files = new Map<string, string>();
  const downloads: string[] = [];

  return {
    files,
    downloads,
    reset: () => {
      downloads.length = 0;
    },
    async listFiles(dir: string) {
      const prefix = `${dir}/`;
      return [...files.keys()]
        .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes('/'))
        .map((path) => ({ name: path.slice(prefix.length), size: files.get(path)!.length, lastModified: '2026-01-01T00:00:00.000Z' }));
    },
    async downloadFile(path: string) {
      downloads.push(path);
      if (!files.has(path)) {
        throw new WebDAVRequestError('not found', { status: 404, path, operation: 'download' });
      }
      return files.get(path)!;
    },
    async uploadFile(path: string, content: string) {
      files.set(path, content);
    },
    async deleteFile(path: string) {
      files.delete(path);
    },
    async createDirectory() {},
  };
};

const writeBackupFile = (client: ReturnType<typeof createClient>, id: string, timestamp: string, permanent = false) => {
  client.files.set(`${BACKUPS_DIR}/${id}.json`, JSON.stringify({
    version: '1',
    metadata: { id, timestamp, bookmarkCount: 3, folderCount: 1, checksum: 'c', deviceId: 'd1', encrypted: false, permanent },
    bookmarks: [],
  }));
};

test('第一次列备份逐份读取并写出索引，第二次只读索引不再下载快照', async () => {
  const client = createClient();
  writeBackupFile(client, 'backup_1000', '2026-01-01T00:00:00.000Z');
  writeBackupFile(client, 'backup_2000', '2026-01-02T00:00:00.000Z');
  const manager = new ManifestManager(client as never);

  const first = await manager.listBackups();
  assert.equal(first.length, 2);
  assert.equal(first[0].bookmarkCount, 3);
  assert.ok(client.files.has(`${BACKUPS_DIR}/index.json`), '应回填索引文件');

  client.reset();
  const second = await manager.listBackups();
  assert.deepEqual(second, first);
  // 只读索引这一份，备份快照一份都不下载
  assert.deepEqual(client.downloads, [`${BACKUPS_DIR}/index.json`]);
});

test('清理旧备份只读索引，删掉最老的几份并同步更新索引', async () => {
  const client = createClient();
  writeBackupFile(client, 'backup_1000', '2026-01-01T00:00:00.000Z');
  writeBackupFile(client, 'backup_2000', '2026-01-02T00:00:00.000Z');
  writeBackupFile(client, 'backup_3000', '2026-01-03T00:00:00.000Z');
  const manager = new ManifestManager(client as never);

  await manager.listBackups();
  client.reset();

  const removed = await manager.cleanOldBackups(1);

  assert.equal(removed, 2);
  assert.ok(client.files.has(`${BACKUPS_DIR}/backup_3000.json`), '最新的那份要保留');
  assert.equal(client.files.has(`${BACKUPS_DIR}/backup_1000.json`), false);
  // 全程没有下载任何备份快照
  assert.deepEqual(client.downloads.filter((path) => !path.endsWith('index.json')), []);

  const remaining = await manager.listBackups();
  assert.deepEqual(remaining.map((item) => item.filename), ['backup_3000.json']);
});

test('永久备份不会被清理，计数按非永久条目算', async () => {
  const client = createClient();
  writeBackupFile(client, 'backup_1000', '2026-01-01T00:00:00.000Z', true);
  writeBackupFile(client, 'backup_2000', '2026-01-02T00:00:00.000Z');
  writeBackupFile(client, 'backup_3000', '2026-01-03T00:00:00.000Z');
  const manager = new ManifestManager(client as never);

  await manager.listBackups();
  const removed = await manager.cleanOldBackups(1);

  assert.equal(removed, 1);
  assert.ok(client.files.has(`${BACKUPS_DIR}/backup_1000.json`), '标为永久的备份必须保留');
  assert.ok(client.files.has(`${BACKUPS_DIR}/backup_3000.json`));
});

test('索引损坏时回退逐份读取并重建，不影响列表结果', async () => {
  const client = createClient();
  writeBackupFile(client, 'backup_1000', '2026-01-01T00:00:00.000Z');
  client.files.set(`${BACKUPS_DIR}/index.json`, '{ 坏掉的 json');
  const manager = new ManifestManager(client as never);

  const list = await manager.listBackups();

  assert.deepEqual(list.map((item) => item.filename), ['backup_1000.json']);
  assert.match(client.files.get(`${BACKUPS_DIR}/index.json`)!, /backup_1000/);
});

test('删除单份备份时同步更新索引，避免列表残留幽灵条目', async () => {
  const client = createClient();
  writeBackupFile(client, 'backup_1000', '2026-01-01T00:00:00.000Z');
  writeBackupFile(client, 'backup_2000', '2026-01-02T00:00:00.000Z');
  const manager = new ManifestManager(client as never);

  await manager.listBackups();
  await manager.deleteBackup('backup_1000.json');
  client.reset();

  const list = await manager.listBackups();
  assert.deepEqual(list.map((item) => item.filename), ['backup_2000.json']);
  assert.deepEqual(client.downloads, [`${BACKUPS_DIR}/index.json`]);
});
