import test from 'node:test';
import assert from 'node:assert/strict';

import { extensionActionMessages } from '../app-config';
import {
  getBackupActionUnavailableMessage,
  resolveDeleteBackupOutcome,
  resolveRestoreBackupOutcome,
} from '../backup-actions';

test('restore/delete 未初始化时返回对应提示', () => {
  assert.equal(getBackupActionUnavailableMessage('restore'), '当前版本的备份恢复依赖云同步，请先完成 WebDAV 配置');
  assert.equal(getBackupActionUnavailableMessage('delete'), '当前版本的备份删除依赖云同步，请先完成 WebDAV 配置');
});

test('restore 成功时返回 warning 日志消息', () => {
  assert.deepEqual(resolveRestoreBackupOutcome({ success: true }, extensionActionMessages.restoredBackup), {
    ok: true,
    logLevel: 'warning',
    logMessage: '已恢复备份',
  });
});

test('restore 失败时返回错误日志与异常消息', () => {
  assert.deepEqual(resolveRestoreBackupOutcome({ success: false, error: '找不到备份' }, extensionActionMessages.restoredBackup), {
    ok: false,
    logLevel: 'error',
    logMessage: '恢复失败: 找不到备份',
    errorMessage: '找不到备份',
  });
});

test('delete 成功时返回 warning 日志消息', () => {
  assert.deepEqual(resolveDeleteBackupOutcome(true), {
    ok: true,
    logLevel: 'warning',
    logMessage: extensionActionMessages.deletedBackup,
  });
});

test('delete 失败时返回错误日志与异常消息', () => {
  assert.deepEqual(resolveDeleteBackupOutcome(false), {
    ok: false,
    logLevel: 'error',
    logMessage: '删除失败: 无法删除备份',
    errorMessage: '无法删除备份',
  });
});
