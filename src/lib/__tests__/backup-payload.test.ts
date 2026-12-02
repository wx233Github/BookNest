import test from 'node:test';
import assert from 'node:assert/strict';

import { extensionActionMessages } from '../app-config';
import { resolveCreateBackupOutcome } from '../backup-payload';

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
