import test from 'node:test';
import assert from 'node:assert/strict';

import type { CompareResult, SyncManifest } from '../../core/types/sync';
import { createMockDashboardData, defaultSettings } from '../dashboard-defaults';
import { buildDashboardCompare, buildDashboardResponse, hasConfiguredWebdav } from '../dashboard-payload';

test('WebDAV 配置完整性判断正确', () => {
  assert.equal(hasConfiguredWebdav(defaultSettings), false);

  assert.equal(
    hasConfiguredWebdav({
      ...defaultSettings,
      webdav: {
        ...defaultSettings.webdav,
        enabled: true,
        baseUrl: 'https://dav.example.com',
        username: 'demo',
        password: 'secret',
      },
    }),
    true
  );
});

test('compare 结果会映射为 dashboard compare 结构', () => {
  const compare: CompareResult = {
    status: 'local_ahead',
    localCount: 2,
    remoteCount: 1,
    differences: [
      {
        type: 'added',
        summary: '新增书签：A',
        bookmark: { id: '1', title: 'A', url: 'https://a.com', parentId: null, parentPath: [], createdAt: '', modifiedAt: '', platform: 'chrome' },
      },
    ],
  };
  const remoteManifest: SyncManifest = {
    version: '1',
    schemaVersion: 'v2',
    lastModified: '',
    deviceId: 'd1',
    devices: [],
    bookmarkCount: 1,
    checksum: '',
  };

  assert.deepEqual(buildDashboardCompare({ settings: defaultSettings, compareResult: compare, remoteManifest }), {
    status: 'local_ahead',
    localCount: 2,
    remoteCount: 1,
    differences: [
      {
        type: 'added',
        summary: '新增书签：A',
        deletedLocally: undefined,
        bookmark: { id: '1', title: 'A', type: undefined, url: 'https://a.com' },
      },
    ],
    remoteManifest: {
      bookmarkCount: 1,
      schemaVersion: 'v2',
    },
  });
});

test('云端书签数使用纯书签口径，排除文件夹', () => {
  const compare: CompareResult = {
    status: 'in_sync',
    localCount: 151,
    remoteCount: 151,
    localBookmarkCount: 132,
    remoteBookmarkCount: 132,
    differences: [],
  };

  const result = buildDashboardCompare({ settings: defaultSettings, compareResult: compare, remoteManifest: null });
  assert.equal(result.remoteManifest?.bookmarkCount, 132);
});

test('remote_missing 时不返回 remoteManifest', () => {
  const compare: CompareResult = {
    status: 'remote_missing',
    localCount: 1,
    remoteCount: 0,
    differences: [],
  };

  assert.deepEqual(buildDashboardCompare({ settings: defaultSettings, compareResult: compare, remoteManifest: null }), {
    status: 'remote_missing',
    localCount: 1,
    remoteCount: 0,
    differences: [],
  });
});

test('未比较时根据配置推导 compare 状态', () => {
  assert.deepEqual(buildDashboardCompare({ settings: defaultSettings }), {
    status: 'not_configured',
    differences: [],
  });

  assert.deepEqual(
    buildDashboardCompare({
      settings: {
        ...defaultSettings,
        webdav: { ...defaultSettings.webdav, enabled: true, baseUrl: 'https://dav.example.com', username: 'demo', password: 'secret' },
      },
    }),
    {
      status: 'remote_error',
      differences: [],
    }
  );
});

test('dashboard 返回值组装会保留基础数据并覆盖实时字段', () => {
  const baseData = createMockDashboardData();
  const next = buildDashboardResponse({
    baseData,
    compare: { status: 'in_sync', differences: [], remoteManifest: { bookmarkCount: 9, schemaVersion: 'v2' } },
    bookmarkCount: 9,
    bookmarkChange: { change: 2, period: '刚刚' },
    lastSync: '2026-04-10T10:00:00.000Z',
    logs: [],
    suggestions: [],
    taskResults: baseData.taskResults,
    settings: defaultSettings,
  });

  assert.equal(next.snapshot.counts.bookmarks, 9);
  assert.deepEqual(next.localChange, { change: 2, period: '刚刚' });
  assert.equal(next.syncState.lastSyncedAt, '2026-04-10T10:00:00.000Z');
  assert.notEqual(next.reviewWorkflow, baseData.reviewWorkflow);
  assert.notEqual(next.reviewWorkflow.stages, baseData.reviewWorkflow.stages);
});
