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

  // 有摘要时把改了哪些挂在后面，只列非零项
  assert.equal(
    resolveSyncActionSuccess('push', { summary: { uploaded: { added: 10, modified: 2, deleted: 0 }, downloaded: { added: 0, modified: 0, deleted: 0 } } }).logMessage,
    '已上传本地变更到云端：新增 10 项、更新 2 项',
  );
  assert.equal(
    resolveSyncActionSuccess('pull', { summary: { uploaded: { added: 0, modified: 0, deleted: 0 }, downloaded: { added: 0, modified: 0, deleted: 1 } } }).logMessage,
    '已从云端下载最新书签：删除 1 项',
  );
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

test('合并日志按上传/下载分方向摊开，而不是把两个方向并成一个「新增」', () => {
  const detailed = resolveSyncActionSuccess('merge', {
    conflictsCount: 0,
    summary: {
      uploaded: { added: 10, modified: 2, deleted: 0 },
      downloaded: { added: 8, modified: 0, deleted: 0 },
    },
  });
  assert.equal(detailed.logMessage, '已合并同步：上传 12 项（新增 10、更新 2）、下载 8 项');

  // 只有一种改动时省略括号；某方向为 0 时整段不出现
  assert.equal(
    resolveSyncActionSuccess('merge', {
      conflictsCount: 0,
      summary: { uploaded: { added: 0, modified: 3, deleted: 0 }, downloaded: { added: 0, modified: 0, deleted: 0 } },
    }).logMessage,
    '已合并同步：上传 3 项',
  );

  // 有冲突时补一句处理口径，且降级为 warning
  const withConflicts = resolveSyncActionSuccess('merge', {
    conflictsCount: 2,
    summary: {
      uploaded: { added: 1, modified: 2, deleted: 0 },
      downloaded: { added: 0, modified: 0, deleted: 0 },
    },
  });
  assert.equal(withConflicts.logLevel, 'warning');
  assert.equal(withConflicts.logMessage, '已合并同步：上传 3 项（新增 1、更新 2） · 其中 2 项冲突按本地保留');
});

test('失败消息会保留动作前缀', () => {
  assert.equal(resolveSyncActionFailureMessage('push', new Error('boom')), '同步失败: boom');
  assert.equal(resolveSyncActionFailureMessage('pull', 'boom'), '拉取失败: boom');
  assert.equal(resolveSyncActionFailureMessage('merge', new Error('boom')), '合并同步失败: boom');
});
