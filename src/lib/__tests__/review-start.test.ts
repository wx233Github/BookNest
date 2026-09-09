import test from 'node:test';
import assert from 'node:assert/strict';

import { prepareFolderReviewStart, prepareGlobalReviewStart } from '../review-start';

const tree = [
  {
    id: 'root',
    title: '根目录',
    children: [
      {
        id: 'folder-1',
        title: '开发',
        children: [
          { id: 'a', title: 'A', url: 'https://a.com', dateAdded: 10 },
          { id: 'b', title: 'B', url: 'https://a.com', dateAdded: 20 },
        ],
      },
      {
        id: 'folder-2',
        title: '阅读',
        children: [{ id: 'c', title: 'C', url: 'https://c.com' }],
      },
    ],
  },
];

test('prepareFolderReviewStart 会规范 scopeIds 并返回 folder_review 阶段', () => {
  const result = prepareFolderReviewStart({
    tree,
    scopeIds: ['folder-1'],
  });

  assert.deepEqual(result.scopeIds, ['folder-1']);
  assert.equal(result.stage, 'folder_review');
  assert.deepEqual(result.summary, [{ id: 'folder-1', title: '开发', count: 2 }]);
});

test('prepareFolderReviewStart 未传 scopeIds 时默认空数组', () => {
  const result = prepareFolderReviewStart({ tree });

  assert.deepEqual(result.scopeIds, []);
  assert.equal(result.stage, 'folder_review');
});

test('prepareFolderReviewStart 会透传中断错误', () => {
  assert.throws(
    () =>
      prepareFolderReviewStart({
        tree,
        throwIfAborted: () => {
          throw new DOMException('用户已取消执行', 'AbortError');
        },
      }),
    (error: unknown) => error instanceof DOMException && error.name === 'AbortError'
  );
});

test('prepareGlobalReviewStart 会返回 global_dedupe 阶段与重复统计', () => {
  const result = prepareGlobalReviewStart({
    tree,
    scopeIds: ['folder-1'],
  });

  assert.deepEqual(result.scopeIds, ['folder-1']);
  assert.equal(result.stage, 'global_dedupe');
  assert.equal(result.summary.duplicateGroups, 1);
  assert.equal(result.summary.duplicateItems, 2);
  assert.equal(result.summary.results.length, 1);
});
