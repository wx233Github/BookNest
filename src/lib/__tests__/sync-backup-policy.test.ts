import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldCreateSyncBackup } from '../sync-backup-policy';

test('本地与云端一致时不创建同步前备份', () => {
  assert.equal(shouldCreateSyncBackup({ status: 'in_sync', localCount: 2, remoteCount: 2, differences: [] }), false);
});

test('本地或云端存在差异时创建同步前备份', () => {
  assert.equal(shouldCreateSyncBackup({ status: 'remote_ahead', localCount: 2, remoteCount: 3, differences: [{ type: 'deleted', bookmark: { id: '3', title: 'Remote', url: 'https://example.com' } as never, remoteVersion: { id: '3', title: 'Remote', url: 'https://example.com' } as never, summary: 'remote' }] }), true);
});
