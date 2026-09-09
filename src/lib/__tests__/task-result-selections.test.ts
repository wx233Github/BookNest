import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeBrokenLinkSelections, normalizeDuplicateSelectionGroup, normalizeDuplicateSelections } from '../task-result-selections';

test('normalizeBrokenLinkSelections 会更新命中项并保留未确认状态', () => {
  const result = normalizeBrokenLinkSelections({
    brokenLinks: {
      id: 'b',
      type: 'broken_links',
      createdAt: 'now',
      total: 2,
      checked: 2,
      flagged: 2,
      confirmed: false,
      items: [
        { id: '1', title: 'A', url: 'a', status: 'broken', message: 'm', selected: false },
        { id: '2', title: 'B', url: 'b', status: 'broken', message: 'm', selected: false },
      ],
    },
    duplicateBookmarks: null,
  }, ['2']);

  assert.equal(result.brokenLinks?.confirmed, false);
  assert.deepEqual(result.brokenLinks?.items.map((item) => item.selected), [false, true]);
});

test('normalizeDuplicateSelectionGroup 无唯一选中时回退最早项', () => {
  const result = normalizeDuplicateSelectionGroup([
    { id: '1', dateAdded: 10, selected: true },
    { id: '2', dateAdded: 5, selected: true },
    { id: '3', dateAdded: null, selected: false },
  ]);

  assert.deepEqual(result.map((item) => item.selected), [false, true, false]);
});

test('normalizeDuplicateSelections 会规范每组唯一 keeper 并保留未确认状态', () => {
  const result = normalizeDuplicateSelections({
    brokenLinks: null,
    duplicateBookmarks: {
      id: 'd',
      type: 'duplicate_bookmarks',
      createdAt: 'now',
      total: 2,
      groups: 1,
      confirmed: false,
      items: [{
        id: 'g1',
        url: 'u',
        count: 2,
        items: [
          { id: '1', title: 'A', url: 'u', parentTitle: 'P', dateAdded: 10, selected: false },
          { id: '2', title: 'B', url: 'u', parentTitle: 'P', dateAdded: 5, selected: false },
        ],
      }],
    },
  }, ['1', '2']);

  assert.equal(result.duplicateBookmarks?.confirmed, false);
  assert.deepEqual(result.duplicateBookmarks?.items[0]?.items.map((item) => item.selected), [false, true]);
});
