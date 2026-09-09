import test from 'node:test';
import assert from 'node:assert/strict';

import { countBookmarksInTree, deriveBookmarkChange } from '../dashboard-metrics';

test('递归统计书签数量时忽略文件夹节点', () => {
  const tree = [
    {
      id: '1',
      title: 'root',
      children: [
        { id: '2', title: 'a', url: 'https://a.com' },
        {
          id: '3',
          title: 'folder',
          children: [
            { id: '4', title: 'b', url: 'https://b.com' },
            { id: '5', title: 'c', url: 'https://c.com' },
          ],
        },
      ],
    },
  ];

  assert.equal(countBookmarksInTree(tree), 3);
});

test('首次统计且存在上次同步时间时显示相对上次同步的数量', () => {
  assert.deepEqual(
    deriveBookmarkChange({ currentCount: 12, previousCount: null, hasLastSyncedAt: true }),
    { nextPreviousCount: 12, change: 12, period: '上次同步' }
  );
});

test('首次统计且不存在上次同步时间时显示今天且无变更', () => {
  assert.deepEqual(
    deriveBookmarkChange({ currentCount: 12, previousCount: null, hasLastSyncedAt: false }),
    { nextPreviousCount: 12, change: 0, period: '今天' }
  );
});

test('后续统计时返回与前次的绝对差值', () => {
  assert.deepEqual(
    deriveBookmarkChange({ currentCount: 15, previousCount: 12, hasLastSyncedAt: true }),
    { nextPreviousCount: 15, change: 3, period: '刚刚' }
  );
});
