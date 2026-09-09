import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDuplicateCheckSummary, collectDuplicateBookmarkMap } from '../duplicate-scan';

test('collectDuplicateBookmarkMap 会按小写 URL 聚合同链接书签', () => {
  const tree = [
    {
      id: '1',
      title: '根目录',
      children: [
        { id: 'a', title: 'A', url: 'HTTPS://EXAMPLE.COM' },
        {
          id: 'b',
          title: '开发',
          children: [{ id: 'c', title: '', url: 'https://example.com', dateAdded: 2 }],
        },
      ],
    },
  ];

  const map = collectDuplicateBookmarkMap(tree);
  assert.equal(map.size, 1);
  assert.deepEqual(map.get('https://example.com'), [
    {
      id: 'a',
      title: 'A',
      url: 'HTTPS://EXAMPLE.COM',
      parentTitle: '根目录',
      dateAdded: null,
    },
    {
      id: 'c',
      title: '未命名书签',
      url: 'https://example.com',
      parentTitle: '开发',
      dateAdded: 2,
    },
  ]);
});

test('buildDuplicateCheckSummary 会生成去重结果并按时间选中最早项', () => {
  const map = new Map([
    ['https://a.com', [
      { id: '2', title: 'B', url: 'https://a.com', parentTitle: '开发', dateAdded: 20 },
      { id: '1', title: 'A', url: 'https://a.com', parentTitle: '书签栏', dateAdded: 10 },
    ]],
  ]);

  const summary = buildDuplicateCheckSummary(map);
  assert.equal(summary.duplicateGroups, 1);
  assert.equal(summary.duplicateItems, 2);
  assert.equal(summary.results.length, 1);
  assert.deepEqual(summary.results[0].items.map((item) => ({ id: item.id, selected: item.selected })), [
    { id: '1', selected: true },
    { id: '2', selected: false },
  ]);
});

test('buildDuplicateCheckSummary 会跳过非重复项', () => {
  const map = new Map([
    ['https://a.com', [{ id: '1', title: 'A', url: 'https://a.com', parentTitle: '书签栏', dateAdded: 10 }]],
  ]);

  const summary = buildDuplicateCheckSummary(map);
  assert.equal(summary.duplicateGroups, 0);
  assert.equal(summary.duplicateItems, 0);
  assert.deepEqual(summary.results, []);
});
