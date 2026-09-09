import test from 'node:test';
import assert from 'node:assert/strict';

import { extensionActionMessages } from '../app-config';
import { getSyncActionUnavailableMessage, resolveSyncActionFailureMessage, resolveSyncActionSuccess } from '../sync-actions';

test('未初始化时返回对应动作的不可用提示', () => {
  assert.equal(getSyncActionUnavailableMessage('push'), '同步失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接');
  assert.equal(getSyncActionUnavailableMessage('pull'), '拉取失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接');
  assert.equal(getSyncActionUnavailableMessage('merge'), '合并失败：云同步尚未初始化，请先完成 WebDAV 配置并检查连接');
});

test('普通同步成功时返回统一状态更新', () => {
  assert.deepEqual(resolveSyncActionSuccess('push'), {
    compareStatus: 'in_sync',
    logLevel: 'info',
    logMessage: extensionActionMessages.syncedToCloud,
  });

  assert.deepEqual(resolveSyncActionSuccess('pull'), {
    compareStatus: 'in_sync',
    logLevel: 'info',
    logMessage: extensionActionMessages.pulledFromCloud,
  });
});

test('合并同步成功时根据冲突数切换日志等级', () => {
  assert.deepEqual(resolveSyncActionSuccess('merge', { conflictsCount: 0 }), {
    compareStatus: 'in_sync',
    logLevel: 'info',
    logMessage: '已执行合并同步，处理 0 项冲突',
  });

  assert.deepEqual(resolveSyncActionSuccess('merge', { conflictsCount: 2 }), {
    compareStatus: 'in_sync',
    logLevel: 'warning',
    logMessage: '已执行合并同步，处理 2 项冲突',
  });
});

test('失败消息会保留动作前缀', () => {
  assert.equal(resolveSyncActionFailureMessage('push', new Error('boom')), '同步失败: boom');
  assert.equal(resolveSyncActionFailureMessage('pull', 'boom'), '拉取失败: boom');
  assert.equal(resolveSyncActionFailureMessage('merge', new Error('boom')), '合并同步失败: boom');
});
