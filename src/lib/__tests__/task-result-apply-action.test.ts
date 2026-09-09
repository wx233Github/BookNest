import test from 'node:test';
import assert from 'node:assert/strict';

import { createTaskResultApplyAction } from '../task-result-apply-action';

test('createTaskResultApplyAction 会删除勾选失效链接和未保留重复书签，并在完成后清空结果', async () => {
  const calls: string[] = [];
  const action = createTaskResultApplyAction({
    loadTaskResults: async () => ({
      brokenLinks: {
        id: 'broken-1',
        type: 'broken_links',
        createdAt: '2026-04-25T00:00:00.000Z',
        total: 2,
        checked: 2,
        flagged: 2,
        confirmed: true,
        items: [
          { id: 'b-keep', title: 'Keep', url: 'https://keep.test', status: 'broken', message: '404', selected: false },
          { id: 'b-drop', title: 'Drop', url: 'https://drop.test', status: 'broken', message: '404', selected: true },
        ],
      },
      duplicateBookmarks: {
        id: 'dup-1',
        type: 'duplicate_bookmarks',
        createdAt: '2026-04-25T00:00:00.000Z',
        total: 2,
        groups: 1,
        confirmed: true,
        items: [
          {
            id: 'group-1',
            url: 'https://same.test',
            count: 2,
            items: [
              { id: 'd-keep', title: 'Keep', url: 'https://same.test', parentTitle: '书签栏', dateAdded: 1, selected: true },
              { id: 'd-drop', title: 'Drop', url: 'https://same.test', parentTitle: '其他', dateAdded: 2, selected: false },
            ],
          },
        ],
      },
    }),
    createBackup: async () => {
      calls.push('backup');
    },
    deleteBookmark: async (bookmarkId) => {
      calls.push(`delete:${bookmarkId}`);
    },
    clearTaskResults: async () => {
      calls.push('clearTaskResults');
    },
  });

  await action.run({ backupBeforeApply: true });

  assert.deepEqual(calls, ['backup', 'delete:b-drop', 'delete:d-drop', 'clearTaskResults']);
});

test('createTaskResultApplyAction 关闭备份时不会创建备份', async () => {
  const calls: string[] = [];
  const action = createTaskResultApplyAction({
    loadTaskResults: async () => ({
      brokenLinks: null,
      duplicateBookmarks: null,
    }),
    createBackup: async () => {
      calls.push('backup');
    },
    deleteBookmark: async (bookmarkId) => {
      calls.push(`delete:${bookmarkId}`);
    },
    clearTaskResults: async () => {
      calls.push('clearTaskResults');
    },
  });

  await action.run({ backupBeforeApply: false });

  assert.deepEqual(calls, ['clearTaskResults']);
});
