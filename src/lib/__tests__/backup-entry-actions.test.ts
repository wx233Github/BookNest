import test from 'node:test';
import assert from 'node:assert/strict';

import { createBackupEntryActions } from '../backup-entry-actions';

type BackupManagerLike = NonNullable<ReturnType<Parameters<typeof createBackupEntryActions>[0]['getBackupManager']>>;

const createBackupManager = (overrides: Partial<BackupManagerLike> = {}): BackupManagerLike => {
  return {
    createBackup: overrides.createBackup ?? (async () => ({ success: true })),
    restoreBackup: overrides.restoreBackup ?? (async () => ({ success: true })),
    deleteBackup: overrides.deleteBackup ?? (async () => true),
    listBackups: overrides.listBackups ?? (async () => []),
  } as BackupManagerLike;
};

test('createBackupEntryActions createBackup 成功时记录成功日志', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createBackupEntryActions({
    getBackupManager: () => createBackupManager(),
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await actions.createBackup();

  assert.deepEqual(logs, [{ message: '创建了新的备份快照', level: 'info' }]);
});

test('createBackupEntryActions restore/delete 失败时复用统一日志并抛错', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const actions = createBackupEntryActions({
    getBackupManager: () => createBackupManager({
      restoreBackup: async () => ({ success: false, error: 'restore boom' }),
      deleteBackup: async () => false,
    }),
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await assert.rejects(() => actions.restoreBackup('b1.json'), /restore boom/);
  await assert.rejects(() => actions.deleteBackup('b1.json'), /无法删除备份/);

  assert.deepEqual(logs, [
    { message: '恢复失败: restore boom', level: 'error' },
    { message: '删除失败: 无法删除备份', level: 'error' },
  ]);
});

test('createBackupEntryActions create/restore/delete 未初始化时直接抛不可用错误', async () => {
  const actions = createBackupEntryActions({
    getBackupManager: () => null,
    pushLog: async () => {},
  });

  await assert.rejects(() => actions.createBackup(), /当前版本的备份依赖云同步/);
  await assert.rejects(() => actions.restoreBackup('b1.json'), /当前版本的备份恢复依赖云同步/);
  await assert.rejects(() => actions.deleteBackup('b1.json'), /当前版本的备份删除依赖云同步/);
});

test('createBackupEntryActions createBackup 异常时记录失败日志并保留原始错误', async () => {
  const logs: Array<{ message: string; level?: string }> = [];
  const error = new Error('disk boom');
  const actions = createBackupEntryActions({
    getBackupManager: () => createBackupManager({
      createBackup: async () => {
        throw error;
      },
    }),
    pushLog: async (message, level) => {
      logs.push({ message, level });
    },
  });

  await assert.rejects(() => actions.createBackup(), (caught: unknown) => caught === error);
  // 取 Error.message，不再把「Error: 」前缀一起印进日志
  assert.deepEqual(logs, [{ message: '备份失败: disk boom', level: 'error' }]);
});

test('createBackupEntryActions 成功后写日志失败时不把 createBackup 伪装成失败', async () => {
  const actions = createBackupEntryActions({
    getBackupManager: () => createBackupManager(),
    pushLog: async (_message, level) => {
      if (level === 'info') {
        throw new Error('log failed');
      }
    },
  });

  await assert.doesNotReject(() => actions.createBackup());
});

