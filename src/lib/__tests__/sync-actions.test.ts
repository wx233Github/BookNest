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
  // 无冲突是常态：不能写「处理 0 项冲突」那种什么都没说的话
  assert.deepEqual(resolveSyncActionSuccess('merge', { conflictsCount: 0 }), {
    compareStatus: 'in_sync',
    logLevel: 'info',
    logMessage: '两端已一致，本次没有改动',
  });

  assert.deepEqual(resolveSyncActionSuccess('merge', { conflictsCount: 2 }), {
    compareStatus: 'in_sync',
    logLevel: 'warning',
    logMessage: '已执行合并同步，处理 2 项冲突',
  });
});

test('合并日志要摊开真实的变更构成，而不是只报总数', () => {
  const detailed = resolveSyncActionSuccess('merge', {
    conflictsCount: 0,
    summary: { added: 2, modified: 5, deleted: 1 },
  });
  assert.equal(detailed.logMessage, '已合并同步：新增 2 项、更新 5 项、删除 1 项');

  // 某类为 0 时不出现「删除 0 项」这种废话
  assert.equal(
    resolveSyncActionSuccess('merge', { conflictsCount: 0, summary: { added: 0, modified: 3, deleted: 0 } }).logMessage,
    '已合并同步：更新 3 项',
  );

  // 有冲突时补一句处理口径，且降级为 warning
  const withConflicts = resolveSyncActionSuccess('merge', {
    conflictsCount: 2,
    summary: { added: 1, modified: 2, deleted: 0 },
  });
  assert.equal(withConflicts.logLevel, 'warning');
  assert.equal(withConflicts.logMessage, '已合并同步：新增 1 项、更新 2 项（其中 2 项冲突按本地保留）');
});

test('失败消息会保留动作前缀', () => {
  assert.equal(resolveSyncActionFailureMessage('push', new Error('boom')), '同步失败: boom');
  assert.equal(resolveSyncActionFailureMessage('pull', 'boom'), '拉取失败: boom');
  assert.equal(resolveSyncActionFailureMessage('merge', new Error('boom')), '合并同步失败: boom');
});
