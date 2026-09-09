import test from 'node:test';
import assert from 'node:assert/strict';

import type { DuplicateBookmarkResultItem } from '../../core/types/task-results';
import { buildDuplicateCheckLogMessage, buildDuplicateCheckTaskResult } from '../duplicate-check';

const duplicateResults: DuplicateBookmarkResultItem[] = [
  {
    id: 'duplicate-group-1',
    url: 'https://a.com',
    count: 2,
    items: [
      { id: '1', title: 'A', url: 'https://a.com', parentTitle: '书签栏', dateAdded: 1, selected: true },
      { id: '2', title: 'B', url: 'https://a.com', parentTitle: '开发', dateAdded: 2, selected: false },
    ],
  },
  {
    id: 'duplicate-group-2',
    url: 'https://b.com',
    count: 3,
    items: [
      { id: '3', title: 'C', url: 'https://b.com', parentTitle: '阅读', dateAdded: 1, selected: true },
      { id: '4', title: 'D', url: 'https://b.com', parentTitle: '阅读', dateAdded: 2, selected: false },
      { id: '5', title: 'E', url: 'https://b.com', parentTitle: '阅读', dateAdded: 3, selected: false },
    ],
  },
];

test('buildDuplicateCheckTaskResult 会生成稳定结果并按 count 降序排序', () => {
  const result = buildDuplicateCheckTaskResult({
    now: '2026-04-10T12:00:00.000Z',
    duplicateGroups: 2,
    duplicateItems: 5,
    results: duplicateResults,
  });

  assert.deepEqual(result, {
    id: 'duplicate-1775822400000',
    type: 'duplicate_bookmarks',
    createdAt: '2026-04-10T12:00:00.000Z',
    total: 5,
    groups: 2,
    confirmed: false,
    items: [duplicateResults[1], duplicateResults[0]],
  });
});

test('buildDuplicateCheckTaskResult 在无重复时 confirmed 为 true', () => {
  const result = buildDuplicateCheckTaskResult({
    now: '2026-04-10T12:00:00.000Z',
    duplicateGroups: 0,
    duplicateItems: 0,
    results: [],
  });

  assert.equal(result.confirmed, true);
  assert.deepEqual(result.items, []);
});

test('buildDuplicateCheckLogMessage 会区分 warning/info', () => {
  assert.equal(
    buildDuplicateCheckLogMessage({ duplicateGroups: 2, duplicateItems: 5 }),
    '重复书签检查完成，发现 2 组重复书签（共 5 个重复项）'
  );

  assert.equal(
    buildDuplicateCheckLogMessage({ duplicateGroups: 0, duplicateItems: 0 }),
    '重复书签检查完成，发现 0 组重复书签（共 0 个重复项）'
  );
});
