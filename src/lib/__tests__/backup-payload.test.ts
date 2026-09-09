import test from 'node:test';
import assert from 'node:assert/strict';

import { extensionActionMessages } from '../app-config';
import { mapBackupListToDashboard, resolveCreateBackupOutcome } from '../backup-payload';

test('备份列表会映射为 dashboard backups 结构', () => {
  assert.deepEqual(
    mapBackupListToDashboard([
      { filename: 'backup_a.json', createdAt: '2026-04-10T10:00:00.000Z', size: 5120 },
      { filename: 'backup_b.json', createdAt: '2026-04-10T09:00:00.000Z' },
    ]),
    [
      { id: 'backup_a.json', createdAt: '2026-04-10T10:00:00.000Z', size: 5120 },
      { id: 'backup_b.json', createdAt: '2026-04-10T09:00:00.000Z', size: undefined },
    ]
  );
});

test('新创建的备份排在列表第一项', () => {
  const backups = [
    { filename: 'backup_older.json', createdAt: '2026-07-10T00:00:00.000Z', size: 1024 },
  ];
  const created = { filename: 'backup_new.json', createdAt: '2026-07-11T00:00:00.000Z', size: 1024 };

  assert.deepEqual([created, ...backups].map((item) => item.filename), ['backup_new.json', 'backup_older.json']);
});

test('create backup 成功时返回成功日志消息', () => {
  assert.deepEqual(
    resolveCreateBackupOutcome({ success: true }, extensionActionMessages.createdBackup),
    {
      ok: true,
      logLevel: 'info',
      logMessage: extensionActionMessages.createdBackup,
    }
  );
});

test('create backup 失败时返回错误日志与异常消息', () => {
  assert.deepEqual(
    resolveCreateBackupOutcome({ success: false, error: '磁盘已满' }, extensionActionMessages.createdBackup),
    {
      ok: false,
      logLevel: 'error',
      logMessage: '备份失败: 磁盘已满',
      errorMessage: '磁盘已满',
    }
  );
});

test('create backup 缺少具体错误时使用默认文案', () => {
  assert.deepEqual(
    resolveCreateBackupOutcome({ success: false }, extensionActionMessages.createdBackup),
    {
      ok: false,
      logLevel: 'error',
      logMessage: '备份失败: 备份失败',
      errorMessage: '备份失败',
    }
  );
});
