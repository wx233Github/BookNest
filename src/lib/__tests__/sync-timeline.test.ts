import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSyncTimeline } from '../sync-timeline';
import type { DashboardData } from '../dashboard-types';

const log = (overrides: Partial<DashboardData['logs'][number]> & { id: string }): DashboardData['logs'][number] => ({
  at: '2026-12-01T10:00:00.000Z',
  message: 'x',
  level: 'info',
  ...overrides,
});

test('只收带结构化 meta 的同步记录，忽略普通文案日志', () => {
  const logs = [
    log({ id: 'a', meta: { action: 'merge', added: 1, modified: 2, deleted: 0 } }),
    log({ id: 'b', message: '已创建备份' }),
    log({ id: 'c', level: 'error', message: '同步失败: boom' }),
    log({ id: 'd', meta: { action: 'push', count: 139, durationMs: 800 } }),
  ];

  const rows = buildSyncTimeline(logs);

  assert.deepEqual(rows.map((row) => row.id), ['a', 'd']);
  assert.equal(rows[0].actionLabel, '合并');
  assert.equal(rows[0].detail, '新增 1 · 更新 2');
  assert.equal(rows[1].actionLabel, '上传');
  assert.equal(rows[1].detail, '共 139 项 · 用时 800ms');
});

test('没有任何改动时写「无改动」而不是空字符串', () => {
  const rows = buildSyncTimeline([log({ id: 'a', meta: { action: 'merge', added: 0, modified: 0, deleted: 0 } })]);
  assert.equal(rows[0].detail, '无改动');
});

test('按 limit 截断（同步中心只展示最近几条）', () => {
  const logs = Array.from({ length: 8 }, (_, index) => log({ id: `l${index}`, meta: { action: 'pull', count: index } }));
  assert.equal(buildSyncTimeline(logs, 4).length, 4);
  assert.equal(buildSyncTimeline(logs, 0).length, 0);
});
