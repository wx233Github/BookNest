import test from 'node:test';
import assert from 'node:assert/strict';

import { getSyncCenterPresentation } from '../view-models';

test('连接异常与未配置分开：remote_error 不再给出「配置 WebDAV」的误导指引', () => {
  const view = getSyncCenterPresentation({
    status: 'remote_error',
    hasDifferences: false,
    localBookmarkCount: 132,
    remoteBookmarkCount: undefined,
  });

  assert.equal(view.layout, 'connection_error');
  assert.equal(view.headline, '连接异常');
  // 关键：不能出现「前往云端同步设置配置 WebDAV」这类未配置引导
  assert.equal(view.showConfigureHint, false);
  assert.equal(view.cloudValueText, '读取失败');
  assert.match(view.cloudActionHintText ?? '', /检查「云端同步设置」中的 WebDAV 连接/);
});

test('未配置状态显示配置引导，且「更多同步操作」不重复同一句提示', () => {
  const view = getSyncCenterPresentation({
    status: 'not_configured',
    hasDifferences: false,
    localBookmarkCount: 0,
    remoteBookmarkCount: undefined,
  });

  assert.equal(view.layout, 'not_configured');
  assert.equal(view.headline, '尚未配置云同步');
  assert.equal(view.showConfigureHint, true);
  // 顶部已有配置引导，底部提示置空避免重复
  assert.equal(view.cloudActionHintText, null);
  assert.equal(view.cloudValueText, '未配置');
});

test('同步正常且两数一致时合并展示', () => {
  const view = getSyncCenterPresentation({
    status: 'in_sync',
    hasDifferences: false,
    localBookmarkCount: 132,
    remoteBookmarkCount: 132,
  });

  assert.equal(view.layout, 'in_sync');
  assert.equal(view.headline, '同步正常');
  assert.equal(view.countsAligned, true);
  assert.equal(view.cloudValueText, '132');
  assert.match(view.cloudActionHintText ?? '', /覆盖云端/);
});

test('同步正常但两数不一致时不合并，云端数字用纯书签口径', () => {
  const view = getSyncCenterPresentation({
    status: 'in_sync',
    hasDifferences: false,
    localBookmarkCount: 132,
    remoteBookmarkCount: 120,
  });

  assert.equal(view.countsAligned, false);
  assert.equal(view.cloudValueText, '120');
});

test('有差异与云端未上传分别映射到对应布局', () => {
  const diff = getSyncCenterPresentation({
    status: 'remote_ahead',
    hasDifferences: true,
    localBookmarkCount: 132,
    remoteBookmarkCount: 140,
  });
  assert.equal(diff.layout, 'differences');
  assert.equal(diff.headline, '同步需要处理');

  const missing = getSyncCenterPresentation({
    status: 'remote_missing',
    hasDifferences: true,
    localBookmarkCount: 132,
    remoteBookmarkCount: undefined,
  });
  assert.equal(missing.layout, 'remote_missing');
  assert.equal(missing.headline, '尚未上传到云端');
  assert.equal(missing.cloudValueText, '未上传');
});
