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
    log({
      id: 'a',
      meta: {
        action: 'merge',
        uploaded: { added: 1, modified: 2, deleted: 0 },
        downloaded: { added: 5, modified: 0, deleted: 0 },
      },
    }),
    log({ id: 'b', message: '已创建备份' }),
    log({ id: 'c', level: 'error', message: '同步失败: boom' }),
    log({ id: 'd', meta: { action: 'push', count: 139 } }),
  ];

  const rows = buildSyncTimeline(logs);

  assert.deepEqual(rows.map((row) => row.id), ['a', 'd']);
  assert.equal(rows[0].actionLabel, '合并');
  // 两个方向各报一句，行里不再出现总条数与耗时
  assert.equal(rows[0].detail, '上传 3 · 下载 5');
  assert.equal(rows[1].actionLabel, '上传');
  assert.equal(rows[1].detail, '共 139 项');
});

test('没有任何改动时写「无改动」而不是空字符串', () => {
  const rows = buildSyncTimeline([log({
    id: 'a',
    meta: {
      action: 'merge',
      uploaded: { added: 0, modified: 0, deleted: 0 },
      downloaded: { added: 0, modified: 0, deleted: 0 },
    },
  })]);
  assert.equal(rows[0].detail, '无改动');
});

test('保留期内的旧结构日志（只有 added/modified/deleted）不退化成「无改动」', () => {
  // 14 天保留期内还可能有升级前写入的日志，按上传方向兜底
  const rows = buildSyncTimeline([log({
    id: 'legacy',
    meta: { action: 'merge', added: 2, modified: 1, deleted: 0 } as DashboardData['logs'][number]['meta'],
  })]);
  assert.equal(rows[0].detail, '上传 3');
});

test('按 limit 截断（同步中心只展示最近几条）', () => {
  const logs = Array.from({ length: 8 }, (_, index) => log({ id: `l${index}`, meta: { action: 'pull', count: index } }));
  assert.equal(buildSyncTimeline(logs, 4).length, 4);
  assert.equal(buildSyncTimeline(logs, 0).length, 0);
});
