import test from 'node:test';
import assert from 'node:assert/strict';

import { getPopupQuickActions } from '../view-models';
import { createMockDashboardData } from '../dashboard-defaults';

const handlers = {
  onSyncPush: () => {},
  onSyncPull: () => {},
  onRefresh: () => {},
  onCreateBackup: () => {},
};

/** 一份已配置好 WebDAV 的设置，确保快捷动作处于「可用」而不是被未配置阻塞 */
const configuredSettings = () => {
  const settings = createMockDashboardData().settings;
  return {
    ...settings,
    webdav: {
      ...settings.webdav,
      enabled: true,
      baseUrl: 'https://dav.example.com',
      username: 'user',
      password: 'pass',
    },
  };
};

test('getPopupQuickActions：检查同步进行中不阻塞/置灰其它动作', () => {
  const actions = getPopupQuickActions(handlers, configuredSettings(), 'refresh', 'in_sync');
  const refresh = actions.find((item) => item.action === 'refresh');
  assert.ok(refresh);
  assert.equal(refresh?.loading, true);
  for (const item of actions) {
    if (item.action === 'refresh') continue;
    assert.equal(item.disabled, false, `${item.label} 不应被「检查同步」阻塞`);
    assert.equal(item.loading, false, `${item.label} 不应显示加载态`);
  }
});

test('getPopupQuickActions：写操作进行中仍阻塞其它动作', () => {
  const actions = getPopupQuickActions(handlers, configuredSettings(), 'syncPush', 'in_sync');
  const upload = actions.find((item) => item.action === 'syncPush');
  const download = actions.find((item) => item.action === 'syncPull');
  const backup = actions.find((item) => item.action === 'createBackup');
  assert.equal(upload?.loading, true);
  assert.equal(download?.disabled, true);
  assert.equal(backup?.disabled, true);
});
