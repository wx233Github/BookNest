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
  assert.deepEqual(resolveRestoreBackupOutcome({ success: true, bookmarkCount: 42 }, 'backup_1.json'), {
    ok: true,
    logLevel: 'warning',
    logMessage: '已恢复备份：backup_1.json（共 42 项书签）',
  });

  // 拿不到条数时不硬写「共 undefined 项」
  assert.equal(
    resolveRestoreBackupOutcome({ success: true }, 'backup_2.json').logMessage,
    '已恢复备份：backup_2.json',
  );
});

test('restore 失败时返回错误日志与异常消息', () => {
  assert.deepEqual(resolveRestoreBackupOutcome({ success: false, error: '找不到备份' }, 'backup_1.json'), {
    ok: false,
    logLevel: 'error',
    logMessage: '恢复失败: 找不到备份',
    errorMessage: '找不到备份',
  });
});

test('delete 成功时返回 warning 日志消息', () => {
  assert.deepEqual(resolveDeleteBackupOutcome(true, 'backup_1.json'), {
    ok: true,
    logLevel: 'warning',
    logMessage: `${extensionActionMessages.deletedBackup}：backup_1.json`,
  });
});

test('delete 失败时返回错误日志与异常消息', () => {
  assert.deepEqual(resolveDeleteBackupOutcome(false, 'backup_1.json'), {
    ok: false,
    logLevel: 'error',
    logMessage: '删除失败: 无法删除备份',
    errorMessage: '无法删除备份',
  });
});
