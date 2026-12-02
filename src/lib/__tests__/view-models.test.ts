import test from 'node:test';
import assert from 'node:assert/strict';

import { describeLogFilters, filterOptionsLogs, getOptionsLogPresentation, getPopupStats } from '../view-models';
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
  logs: [],
  reviewWorkflow: {
    stage: 'idle',
    stages: { folder_review: null, global_dedupe: null, suggestions_ready: null },
  },
  suggestions: [],
  taskResults: { brokenLinks: null, duplicateBookmarks: null },
  settings: defaultSettings,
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

test('getPopupStats 云端 helper 带「同步于」前缀，本地 helper 说明较上次同步的变化', () => {
  const data = createDashboardData();
  data.syncState = { lastSyncedAt: '2026-07-05T01:08:00.000Z' };
  data.localChange = { change: 5, period: '上次同步' };

  const stats = getPopupStats(data, data.localChange);

  assert.match(stats.remoteBookmarks.helper, /^同步于 /);
  assert.equal(stats.localBookmarks.helper, '较上次同步 +5');
});

test('getPopupStats 本地无变化时不显示 helper', () => {
  const data = createDashboardData();
  data.localChange = { change: 0, period: '刚刚' };

  const stats = getPopupStats(data, data.localChange);

  assert.equal(stats.localBookmarks.helper, '');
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

test('describeLogFilters 把级别与关键词组合成筛选摘要', () => {
  assert.equal(describeLogFilters({ levelLabel: '错误', keyword: '' }), '错误');
  assert.equal(describeLogFilters({ levelLabel: null, keyword: ' 备份 ' }), '关键词「备份」');
  assert.equal(describeLogFilters({ levelLabel: '警告', keyword: '同步' }), '警告 + 关键词「同步」');
  assert.equal(describeLogFilters({ levelLabel: null, keyword: '   ' }), '');
});

test('getOptionsLogPresentation 取冒号前的短语作单行标题，并给出「时:分:秒」时钟', () => {
  const presentation = getOptionsLogPresentation({
    id: '1',
    message: 'AI 连接测试失败：连接失败：AI 请求失败：超时',
    level: 'error',
    at: '2026-07-05T08:09:10.000Z',
  });

  assert.equal(presentation.title, 'AI 连接测试失败');
  assert.equal(presentation.rawMessage, 'AI 连接测试失败：连接失败：AI 请求失败：超时');
  assert.match(presentation.absoluteTime, /^\d{2}:\d{2}:\d{2}$/);
  assert.equal(presentation.badge.label, '错误');
});

test('getOptionsLogPresentation 无冒号时截断长消息，多行消息只取首个非空行', () => {
  const long = getOptionsLogPresentation({
    id: '2',
    message: '同步完成，共 10 条书签写入云端并更新本地快照，随后重新统计差异数量为 0 条，仪表盘统计同步刷新',
    level: 'info',
    at: '2026-07-05T08:09:10.000Z',
  });
  assert.equal(long.title.length, 44);
  assert.ok(long.title.endsWith('…'));

  const multiline = getOptionsLogPresentation({
    id: '3',
    message: '\n\nWebDAV 连接测试成功，延迟 309ms\n额外说明',
    level: 'warning',
    at: '2026-07-05T08:09:10.000Z',
  });
  assert.equal(multiline.title, 'WebDAV 连接测试成功，延迟 309ms');
  assert.equal(multiline.badge.label, '警告');
});


