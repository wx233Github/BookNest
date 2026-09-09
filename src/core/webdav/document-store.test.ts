import test from 'node:test';
import assert from 'node:assert/strict';

import { WebDAVDocumentStore } from './document-store';
import { isEncryptedBackupData } from '@/lib/backup-encryption';

const manifest = {
  version: '1',
  lastModified: '2026-07-11T00:00:00.000Z',
  deviceId: 'device-1',
  devices: [],
  bookmarkCount: 0,
  checksum: '',
};

test('WebDAVDocumentStore encrypts manifest content and reads it back', async () => {
  const files = new Map<string, string>();
  const client = {
    uploadFile: async (path: string, content: string) => {
      files.set(path, content);
    },
    downloadFile: async (path: string) => files.get(path) ?? '',
  };
  const store = new WebDAVDocumentStore(client as never, { enabled: true, password: 'secret' });

  await store.writeManifest('manifest.json', manifest);

  assert.equal(isEncryptedBackupData(files.get('manifest.json') ?? ''), true);
  assert.deepEqual(await store.readManifest('manifest.json'), { ...manifest, schemaVersion: 'v2' });
});

test('WebDAVDocumentStore reads legacy plaintext content when encryption is enabled', async () => {
  const client = {
    uploadFile: async () => {},
    downloadFile: async () => JSON.stringify(manifest),
  };
  const store = new WebDAVDocumentStore(client as never, { enabled: true, password: 'secret' });

  assert.deepEqual(await store.readManifest('manifest.json'), manifest);
});

test('WebDAVDocumentStore rejects encrypted content without a password', async () => {
  const files = new Map<string, string>();
  const encryptedStore = new WebDAVDocumentStore({
    uploadFile: async (path: string, content: string) => files.set(path, content),
    downloadFile: async (path: string) => files.get(path) ?? '',
  } as never, { enabled: true, password: 'secret' });
  await encryptedStore.writeManifest('manifest.json', manifest);

  const store = new WebDAVDocumentStore({
    uploadFile: async () => {},
    downloadFile: async (path: string) => files.get(path) ?? '',
  } as never);

  await assert.rejects(() => store.readManifest('manifest.json'), /已加密，请先设置云端加密密码/);
});
