import test from 'node:test';
import assert from 'node:assert/strict';

import { applyPostSyncCompareTruth } from '../sync-compare-truth';
import type { DashboardData } from '../dashboard-types';

test('同步成功后云端数字必须落到本地真值，且差异清空', () => {
  const before: DashboardData['compare'] = {
    status: 'local_ahead',
    localBookmarkCount: 142,
    remoteBookmarkCount: 143,
    remoteManifest: { bookmarkCount: 143 },
    differences: [{ type: 'deleted', bookmark: { id: 'b1', title: 'github.com' }, deletedLocally: true }],
  };

  const after = applyPostSyncCompareTruth(before, 142);

  assert.equal(after.status, 'in_sync');
  assert.deepEqual(after.differences, []);
  // 关键：不能留着同步前的 143，否则首屏会先画 142/143 再改成 142/142
  assert.equal(after.remoteBookmarkCount, 142);
  assert.equal(after.remoteManifest?.bookmarkCount, 142);
});

test('拿不到本地书签数时只清状态与差异，不编造云端数字', () => {
  const before: DashboardData['compare'] = {
    status: 'local_ahead',
    remoteBookmarkCount: 143,
    differences: [{ type: 'added', bookmark: { id: 'b1', title: 'x' } }],
  };

  const after = applyPostSyncCompareTruth(before);

  assert.equal(after.status, 'in_sync');
  assert.deepEqual(after.differences, []);
  assert.equal(after.remoteBookmarkCount, 143);
});
