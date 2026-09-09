import test from 'node:test';
import assert from 'node:assert/strict';

import { filterOptionsLogs, getOptionsDashboardStats, getPopupStats } from '../view-models';
import { defaultSettings } from '../dashboard-defaults';
import type { DashboardData } from '../dashboard-types';

const createDashboardData = (): DashboardData => ({
  snapshot: { counts: { bookmarks: 12 } },
  localChange: { change: 0, period: '今天' },
  compare: {
    status: 'remote_ahead',
    differences: [],
    remoteManifest: {
      bookmarkCount: 423,
      schemaVersion: 'v2',
    },
  },
  syncState: { lastSyncedAt: null },
  backups: [],
  logs: [],
  reviewWorkflow: {
    stage: 'idle',
    stages: { folder_review: null, global_dedupe: null, suggestions_ready: null },
  },
  suggestions: [],
  taskResults: { brokenLinks: null, duplicateBookmarks: null },
  settings: defaultSettings,
});

test('getOptionsDashboardStats 不向用户暴露远端 schema 版本 helper', () => {
  const stats = getOptionsDashboardStats(createDashboardData());
  const remoteBookmarks = stats[1];

  assert.equal(remoteBookmarks?.value, 423);
  assert.equal((remoteBookmarks as { helper?: unknown } | undefined)?.helper, undefined);
});

test('getPopupStats 在没有真实同步时间时不返回占位时间 helper', () => {
  const stats = getPopupStats(createDashboardData());

  assert.equal(stats.remoteBookmarks.value, '423');
  assert.notEqual(stats.remoteBookmarks.helper, '--');
});

test('getPopupStats 未配置 WebDAV 时不返回尚未配置云同步 helper', () => {
  const data = createDashboardData();
  data.compare = {
    ...data.compare,
    status: 'not_configured',
    remoteManifest: undefined,
  };

  const stats = getPopupStats(data);

  assert.equal(stats.remoteBookmarks.value, '未配置');
  assert.notEqual(stats.remoteBookmarks.helper, '尚未配置云同步');
});

test('filterOptionsLogs 按级别与关键词过滤日志', () => {
  const data = createDashboardData();
  data.logs = [
    { id: '1', message: '同步完成，共 10 条', level: 'info', at: '2026-07-05T00:00:00.000Z' },
    { id: '2', message: '同步失败', level: 'error', at: '2026-07-05T00:00:01.000Z' },
    { id: '3', message: '备份写入云端', level: 'info', at: '2026-07-05T00:00:02.000Z' },
  ];

  const all = filterOptionsLogs({ logs: data.logs, level: 'all', keyword: '' });
  assert.deepEqual(all.map((l) => l.id), ['1', '2', '3']);

  const errors = filterOptionsLogs({ logs: data.logs, level: 'error', keyword: '' });
  assert.deepEqual(errors.map((l) => l.id), ['2']);

  const kw = filterOptionsLogs({ logs: data.logs, level: 'all', keyword: '备份' });
  assert.deepEqual(kw.map((l) => l.id), ['3']);

  const kwLevel = filterOptionsLogs({ logs: data.logs, level: 'info', keyword: '同步' });
  assert.deepEqual(kwLevel.map((l) => l.id), ['1']);

  const empty = filterOptionsLogs({ logs: data.logs, level: 'all', keyword: '不存在' });
  assert.deepEqual(empty, []);
});
