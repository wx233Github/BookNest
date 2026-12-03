import test from 'node:test';
import assert from 'node:assert/strict';

import { filterOptionsLogs, getLogDayGroups, getLogSummaryLine, getOptionsLogPresentation, getPopupStats } from '../view-models';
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

test('getOptionsLogPresentation 保留首行全文，不再按冒号截断', () => {
  const presentation = getOptionsLogPresentation({
    id: '1',
    message: 'AI 连接测试失败：连接失败：AI 请求失败：超时',
    level: 'error',
    at: '2026-07-05T08:09:10.000Z',
  });

  // 按冒号截断后只剩「AI 连接测试失败」，搜索「超时」时命中词整条不可见
  assert.equal(presentation.title, 'AI 连接测试失败：连接失败：AI 请求失败：超时');
  assert.equal(presentation.levelLabel, '错误');
  assert.match(presentation.absoluteTime, /^\d{2}:\d{2}:\d{2}$/);
  assert.deepEqual(presentation.segments, [{ text: presentation.title, hit: false }]);
  // 首行已经在列表里显示过，展开区不再重复
  assert.equal(presentation.detail, '');
});

test('getOptionsLogPresentation 超长首行截断，多行消息只取首个非空行', () => {
  const long = getOptionsLogPresentation({
    id: '2',
    message: '同步完成，共 10 条书签写入云端并更新本地快照，随后重新统计差异数量为 0 条，仪表盘统计同步刷新完毕并再次核对了一遍云端条目数量',
    level: 'info',
    at: '2026-07-05T08:09:10.000Z',
  });
  assert.equal(long.title.length, 60);
  assert.ok(long.title.endsWith('…'));

  const multiline = getOptionsLogPresentation({
    id: '3',
    message: '\n\nWebDAV 连接测试成功，延迟 309ms\n额外说明',
    level: 'warning',
    at: '2026-07-05T08:09:10.000Z',
  });
  assert.equal(multiline.title, 'WebDAV 连接测试成功，延迟 309ms');
  assert.equal(multiline.levelLabel, '警告');
});

test('搜索命中时把关键词切出来高亮，命中在正文里也能看到', () => {
  const onFirstLine = getOptionsLogPresentation(
    { id: '4', message: '同步完成：新增 12，修改 4，删除 0', level: 'info', at: '2026-07-05T08:09:10.000Z' },
    '新增'
  );
  assert.deepEqual(onFirstLine.segments.filter((s) => s.hit).map((s) => s.text), ['新增']);

  // 命中词在首行之外：列表行改成命中处附近的窗口，而不是永远显示首行
  const detailOnly = getOptionsLogPresentation(
    { id: '5', message: '同步失败\n请求方法：PUT\n耗时：482ms\n错误码 TOKEN_EXPIRED', level: 'error', at: '2026-07-05T08:09:10.000Z' },
    'TOKEN_EXPIRED'
  );
  assert.match(detailOnly.title, /TOKEN_EXPIRED/);
  assert.ok(detailOnly.segments.some((s) => s.hit));
});

test('getLogDayGroups 按本地日期分组：今天 / 昨天 / 月-日，跨年补全年', () => {
  const now = new Date(2026, 11, 4, 0, 30).getTime();
  const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();
  const items = [
    getOptionsLogPresentation({ id: 'a', message: '夜里一条', level: 'error', at: at(2026, 12, 4, 0, 20) }),
    getOptionsLogPresentation({ id: 'b', message: '昨晚一条', level: 'warning', at: at(2026, 12, 3, 23, 59) }),
    getOptionsLogPresentation({ id: 'c', message: '前天一条', level: 'info', at: at(2026, 12, 2, 22, 41) }),
    getOptionsLogPresentation({ id: 'd', message: '去年的', level: 'error', at: at(2025, 12, 31, 10, 0) }),
  ];

  const groups = getLogDayGroups(items, now);
  assert.deepEqual(groups.map((g) => g.label), ['今天 · 12-04', '昨天 · 12-03', '12-02', '2025-12-31']);
  assert.equal(groups[0].errorCount, 1);
  assert.equal(groups[1].warningCount, 1);
  assert.equal(groups[0].items[0].absoluteTime, '00:20:00');
});

test('getLogSummaryLine 默认给全量概览，筛选后只给命中数', () => {
  const overview = { totalCount: 15, errorCount: 3, warningCount: 4 };

  const idle = getLogSummaryLine({ overview, filteredCount: 15, hasFilters: false });
  assert.equal(idle?.text, '3 错误 · 4 警告 · 共 15 条');
  assert.equal(idle?.action?.kind, 'toggleError');

  const filtered = getLogSummaryLine({ overview, filteredCount: 2, hasFilters: true });
  assert.equal(filtered?.text, '已筛选 · 2 条');
  assert.equal(filtered?.action?.label, '清除筛选');

  // 筛选后一条都没命中：摘要行让位给空态，避免「0 条」与「未命中」重复
  assert.equal(getLogSummaryLine({ overview, filteredCount: 0, hasFilters: true }), null);

  // 没有日志时整行不出现，也不再显示「0 错误 · 0 警告」
  assert.equal(
    getLogSummaryLine({ overview: { totalCount: 0, errorCount: 0, warningCount: 0 }, filteredCount: 0, hasFilters: false }),
    null
  );
});


