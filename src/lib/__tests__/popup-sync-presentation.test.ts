import test from 'node:test';
import assert from 'node:assert/strict';
import { getPopupSyncPresentation } from '@/lib/view-models';
import { defaultSettings } from '@/lib/dashboard-defaults';
import type { DashboardData } from '@/lib/dashboard-types';

type Difference = DashboardData['compare']['differences'][number];

/** 造差异条目：默认是书签，传 kind='folder' 造文件夹差异 */
const diff = (
  type: Difference['type'],
  id: string,
  kind: 'bookmark' | 'folder' = 'bookmark'
): Difference => ({ type, bookmark: { id, title: id, type: kind } });

const makeData = (overrides: {
  status: DashboardData['compare']['status'];
  local: number;
  remote?: number;
  diffs?: Difference[];
}): DashboardData => ({
  snapshot: { counts: { bookmarks: overrides.local } },
  localChange: { change: 0, period: '今天' },
  compare: {
    status: overrides.status,
    remoteManifest: overrides.remote === undefined ? undefined : { bookmarkCount: overrides.remote },
    differences: overrides.diffs ?? [],
  },
  syncState: { lastSyncedAt: '2026-12-05T07:00:00.000Z' },
  logs: [],
  reviewWorkflow: { stage: 'idle', stages: { folder_review: null, global_dedupe: null, suggestions_ready: null } },
  suggestions: [],
  taskResults: { brokenLinks: null, duplicateBookmarks: null },
  settings: defaultSettings,
});

test('in_sync：同步正常，无动作，满环', () => {
  const p = getPopupSyncPresentation(makeData({ status: 'in_sync', local: 842, remote: 842 }));
  assert.equal(p.mode, 'in_sync');
  assert.equal(p.title, '同步正常');
  assert.equal(p.pending, 0);
  assert.equal(p.action, 'none');
  assert.equal(p.percent, 100);
});

test('local_ahead：待上传项数取差异条目，而不是两端计数差', () => {
  const diffs = Array.from({ length: 16 }, (_, index) => diff('added', `b-${index}`));
  const p = getPopupSyncPresentation(makeData({ status: 'local_ahead', local: 842, remote: 826, diffs }));
  assert.equal(p.mode, 'local_ahead');
  assert.equal(p.pending, 16);
  assert.equal(p.queueLabel, '16 项待上传');
  assert.equal(p.pendingUnit, '项待上传');
  assert.equal(p.title, '本地有更新待上传');
  assert.equal(p.action, 'push');
  assert.equal(p.actionLabel, '同步 · 上传');
});

test('remote_ahead：云端有更新待下载，动作 pull', () => {
  const p = getPopupSyncPresentation(
    makeData({ status: 'remote_ahead', local: 842, remote: 847, diffs: [diff('deleted', 'r-1'), diff('deleted', 'r-2')] })
  );
  assert.equal(p.mode, 'remote_ahead');
  assert.equal(p.pending, 2);
  assert.equal(p.queueLabel, '2 项待下载');
  assert.equal(p.title, '云端有更新待下载');
  assert.equal(p.action, 'pull');
});

test('conflict：两侧改动，动作 merge', () => {
  const p = getPopupSyncPresentation(
    makeData({ status: 'conflict', local: 842, remote: 845, diffs: [diff('modified', 'c-1')] })
  );
  assert.equal(p.mode, 'conflict');
  assert.equal(p.pending, 1);
  assert.equal(p.queueLabel, '1 项待处理');
  assert.equal(p.title, '两侧均有改动');
  assert.equal(p.action, 'merge');
  assert.equal(p.actionLabel, '合并冲突');
});

test('只有文件夹差异时不能说「0 项待下载」', () => {
  // 本地删掉一个文件夹、云端还留着：两端书签数相等，旧口径会算出 0 项
  const p = getPopupSyncPresentation(
    makeData({ status: 'remote_ahead', local: 842, remote: 842, diffs: [diff('deleted', 'f-1', 'folder')] })
  );
  assert.equal(p.pending, 1);
  assert.equal(p.queueLabel, '1 个文件夹待下载');
  assert.equal(p.pendingUnit, '个文件夹待下载');
  assert.ok(p.percent < 100, '还有差异时环不能画满，满环的语义是没有待处理项');
});

test('两边各改一条（条数相同）时按差异条目计数', () => {
  const p = getPopupSyncPresentation(
    makeData({ status: 'conflict', local: 842, remote: 842, diffs: [diff('modified', 'a'), diff('modified', 'b')] })
  );
  assert.equal(p.pending, 2);
  assert.equal(p.queueLabel, '2 项待处理');
  assert.ok(p.percent < 100);
});

test('remote_missing：尚未上传，待上传数就是本地书签数', () => {
  const p = getPopupSyncPresentation(makeData({ status: 'remote_missing', local: 100 }));
  assert.equal(p.mode, 'remote_missing');
  assert.equal(p.title, '尚未上传到云端');
  assert.equal(p.pending, 100);
  assert.equal(p.queueLabel, '100 项待上传');
  assert.equal(p.action, 'push');
  assert.equal(p.percent, 0);
});

test('remote_error：无法连接，虚线，动作 retry', () => {
  const p = getPopupSyncPresentation(makeData({ status: 'remote_error', local: 842 }));
  assert.equal(p.mode, 'remote_error');
  assert.equal(p.title, '连接异常');
  assert.equal(p.pending, 0);
  assert.equal(p.action, 'retry');
  assert.equal(p.dashed, true);
});

test('not_configured：未配置，虚线，动作 configure', () => {
  const p = getPopupSyncPresentation(makeData({ status: 'not_configured', local: 842 }));
  assert.equal(p.mode, 'not_configured');
  assert.equal(p.action, 'configure');
  assert.equal(p.dashed, true);
});

test('展示模型任何字段都不出现「差额」字样', () => {
  const statuses: DashboardData['compare']['status'][] = [
    'in_sync',
    'local_ahead',
    'remote_ahead',
    'conflict',
    'remote_missing',
    'not_configured',
    'remote_error',
  ];
  for (const status of statuses) {
    const p = getPopupSyncPresentation(makeData({ status, local: 842, remote: 826, diffs: [diff('added', 'x')] }));
    assert.equal(JSON.stringify(p).includes('差额'), false, `status ${status} 不应包含「差额」`);
  }
});

test('云端数字与差异同源推导：旧口径 manifest 150 也会显示 145，不再与设置页打架', () => {
  const p = getPopupSyncPresentation(
    makeData({ status: 'remote_ahead', local: 143, remote: 150, diffs: [diff('deleted', 'r-1'), diff('deleted', 'r-2')] })
  );
  assert.equal(p.metaRemote, 145, '云端 = 本地 143 + 2 个云端独有书签，与「2 项待下载」一致');
  assert.equal(p.pending, 2);
});

test('本地已删除、云端还留着：方向应是上传（删除云端）而不是下载', () => {
  const data = makeData({
    status: 'remote_ahead',
    local: 149,
    remote: 150,
    diffs: [
      { type: 'deleted', deletedLocally: true, bookmark: { id: 'r-1', title: 'r-1', url: 'https://github.com/x' } } as Difference,
    ],
  });
  const p = getPopupSyncPresentation(data);
  assert.equal(p.mode, 'local_ahead');
  assert.equal(p.action, 'push');
  assert.equal(p.pending, 1);
  assert.equal(p.queueLabel, '1 项待上传');
});

test('跨类型拆分后（本地新增书签 + 云端文件夹已删除）判为上传，云端数 150', () => {
  const data = makeData({
    status: 'conflict',
    local: 151,
    remote: 151,
    diffs: [
      { type: 'added', bookmark: { id: 'v1', title: 'GitHub', url: 'https://github.com/Lyncrisy/OneSSH' } } as Difference,
      { type: 'deleted', deletedLocally: true, bookmark: { id: 'vf', title: '视频', type: 'folder' } } as Difference,
    ],
  });
  const p = getPopupSyncPresentation(data);
  assert.equal(p.mode, 'local_ahead');
  assert.equal(p.action, 'push');
  assert.equal(p.pending, 1);
  assert.equal(p.metaRemote, 150, '云端 = 本地 151 − 本地新增 1 + 云端独有 0');
});

test('本地修改（side=local）：原始 status 就算是冲突，也应按「待上传」显示', () => {
  const data = makeData({
    status: 'conflict',
    local: 151,
    remote: 151,
    diffs: [
      { type: 'modified', side: 'local', bookmark: { id: 'm1', title: 'GitHub', url: 'https://github.com/x' } } as Difference,
    ],
  });
  const p = getPopupSyncPresentation(data);
  assert.equal(p.mode, 'local_ahead');
  assert.equal(p.action, 'push');
  assert.equal(p.actionLabel, '同步 · 上传');
  assert.equal(p.pending, 1);
});

test('两侧都改（side=both）才显示合并冲突', () => {
  const data = makeData({
    status: 'local_ahead',
    local: 151,
    remote: 151,
    diffs: [
      { type: 'modified', side: 'both', bookmark: { id: 'm1', title: 'GitHub', url: 'https://github.com/x' } } as Difference,
    ],
  });
  const p = getPopupSyncPresentation(data);
  assert.equal(p.mode, 'conflict');
  assert.equal(p.action, 'merge');
});
