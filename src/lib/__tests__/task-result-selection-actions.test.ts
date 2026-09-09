import test from 'node:test';
import assert from 'node:assert/strict';

import { createMockDashboardData } from '../dashboard-defaults';
import { createTaskResultSelectionActions } from '../task-result-selection-actions';
import type { TaskResultsState } from '@/core/types/task-results';

test('createTaskResultSelectionActions updateBrokenLinkSelections 会归一化后写回', async () => {
  let savedState!: TaskResultsState;
  const actions = createTaskResultSelectionActions({
    saveTaskResults: async (updater) => {
      savedState = updater({
        brokenLinks: {
          id: 'broken-1',
          type: 'broken_links',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 2,
          checked: 2,
          flagged: 2,
          confirmed: false,
          items: [
            { id: 'a', title: 'A', url: 'https://a.test', status: 'broken', message: 'bad', selected: false },
            { id: 'b', title: 'B', url: 'https://b.test', status: 'timeout', message: 'slow', selected: false },
          ],
        },
        duplicateBookmarks: null,
      });
      return savedState;
    },
  });

  await actions.updateBrokenLinkSelections(['b']);

  assert.equal(savedState.brokenLinks?.confirmed, false);
  assert.equal(savedState.brokenLinks?.items[0]?.selected, false);
  assert.equal(savedState.brokenLinks?.items[1]?.selected, true);
});

test('createTaskResultSelectionActions updateDuplicateBookmarkSelections 会归一化 keeper', async () => {
  let savedState!: TaskResultsState;
  const actions = createTaskResultSelectionActions({
    saveTaskResults: async (updater) => {
      savedState = updater({
        brokenLinks: null,
        duplicateBookmarks: {
          id: 'dup-1',
          type: 'duplicate_bookmarks',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 2,
          groups: 1,
          confirmed: false,
          items: [
            {
              id: 'group-1',
              url: 'https://same.test',
              count: 2,
              items: [
                { id: 'a', title: 'A', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: false },
                { id: 'b', title: 'B', url: 'https://same.test', parentTitle: 'P', dateAdded: 2, selected: false },
              ],
            },
          ],
        },
      });
      return savedState;
    },
  });

  await actions.updateDuplicateBookmarkSelections(['b']);

  assert.equal(savedState.duplicateBookmarks?.confirmed, false);
  assert.equal(savedState.duplicateBookmarks?.items[0]?.items[0]?.selected, false);
  assert.equal(savedState.duplicateBookmarks?.items[0]?.items[1]?.selected, true);
});

test('createTaskResultSelectionActions 只有 markConfirmed 时才写 confirmed=true', async () => {
  let savedState!: TaskResultsState;
  const actions = createTaskResultSelectionActions({
    saveTaskResults: async (updater) => {
      savedState = updater({
        brokenLinks: {
          id: 'broken-1',
          type: 'broken_links',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 2,
          checked: 2,
          flagged: 2,
          confirmed: false,
          items: [
            { id: 'a', title: 'A', url: 'https://a.test', status: 'broken', message: 'bad', selected: false },
            { id: 'b', title: 'B', url: 'https://b.test', status: 'timeout', message: 'slow', selected: false },
          ],
        },
        duplicateBookmarks: {
          id: 'dup-1',
          type: 'duplicate_bookmarks',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 2,
          groups: 1,
          confirmed: false,
          items: [
            {
              id: 'group-1',
              url: 'https://same.test',
              count: 2,
              items: [
                { id: 'x', title: 'X', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: true },
                { id: 'y', title: 'Y', url: 'https://same.test', parentTitle: 'P', dateAdded: 2, selected: false },
              ],
            },
          ],
        },
      });
      return savedState;
    },
  });

  await actions.updateBrokenLinkSelections(['b'], { markConfirmed: true });
  assert.equal(savedState.brokenLinks?.confirmed, true);

  await actions.updateDuplicateBookmarkSelections(['y'], { markConfirmed: true });
  assert.equal(savedState.duplicateBookmarks?.confirmed, true);
});

test('createTaskResultSelectionActions 更新 brokenLinks 选择时不污染 duplicateBookmarks', async () => {
  let savedState!: TaskResultsState;
  const duplicateBookmarks: NonNullable<TaskResultsState['duplicateBookmarks']> = {
    id: 'dup-1',
    type: 'duplicate_bookmarks',
    createdAt: '2026-04-10T00:00:00.000Z',
    total: 2,
    groups: 1,
    confirmed: false,
    items: [
      {
        id: 'group-1',
        url: 'https://same.test',
        count: 2,
        items: [
          { id: 'a', title: 'A', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: true },
          { id: 'b', title: 'B', url: 'https://same.test', parentTitle: 'P', dateAdded: 2, selected: false },
        ],
      },
    ],
  };
  const actions = createTaskResultSelectionActions({
    saveTaskResults: async (updater) => {
      savedState = updater({
        brokenLinks: {
          id: 'broken-1',
          type: 'broken_links',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 2,
          checked: 2,
          flagged: 2,
          confirmed: false,
          items: [
            { id: 'a', title: 'A', url: 'https://a.test', status: 'broken', message: 'bad', selected: false },
            { id: 'b', title: 'B', url: 'https://b.test', status: 'timeout', message: 'slow', selected: false },
          ],
        },
        duplicateBookmarks,
      });
      return savedState;
    },
  });

  await actions.updateBrokenLinkSelections(['b']);

  assert.deepEqual(savedState.duplicateBookmarks, duplicateBookmarks);
});

test('createTaskResultSelectionActions 会优先使用注入的归一化 helper', async () => {
  const calls: string[] = [];
  let savedState!: TaskResultsState;

  const actions = createTaskResultSelectionActions({
    saveTaskResults: async (updater) => {
      savedState = updater({
        brokenLinks: null,
        duplicateBookmarks: null,
      });
      return savedState;
    },
    normalizeBrokenLinkSelections: (current, selectedIds) => {
      calls.push(`broken:${selectedIds.join(',')}`);
      return {
        ...current,
        brokenLinks: {
          id: 'broken-injected',
          type: 'broken_links',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 1,
          checked: 1,
          flagged: 1,
          confirmed: true,
          items: [
            { id: 'x', title: 'X', url: 'https://x.test', status: 'broken', message: 'bad', selected: true },
          ],
        },
      };
    },
    normalizeDuplicateSelections: (current, selectedIds) => {
      calls.push(`duplicate:${selectedIds.join(',')}`);
      return {
        ...current,
        duplicateBookmarks: {
          id: 'dup-injected',
          type: 'duplicate_bookmarks',
          createdAt: '2026-04-10T00:00:00.000Z',
          total: 1,
          groups: 1,
          confirmed: true,
          items: [
            {
              id: 'group-injected',
              url: 'https://same.test',
              count: 1,
              items: [
                { id: 'k', title: 'K', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: true },
              ],
            },
          ],
        },
      };
    },
  });

  await actions.updateBrokenLinkSelections(['x']);
  assert.equal(savedState.brokenLinks?.id, 'broken-injected');

  await actions.updateDuplicateBookmarkSelections(['k']);
  assert.equal(savedState.duplicateBookmarks?.id, 'dup-injected');
  assert.deepEqual(calls, ['broken:x', 'duplicate:k']);
});

test('createTaskResultSelectionActions updateBrokenLinkSelections 会同步更新内存 taskResults', async () => {
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-10T00:00:00.000Z',
      total: 2,
      checked: 2,
      flagged: 2,
      confirmed: false,
      items: [
        { id: 'a', title: 'A', url: 'https://a.test', status: 'broken', message: 'bad', selected: false },
        { id: 'b', title: 'B', url: 'https://b.test', status: 'timeout', message: 'slow', selected: false },
      ],
    },
    duplicateBookmarks: null,
  };
  let current = dashboard;

  const actions = createTaskResultSelectionActions({
    getDashboard: () => current,
    setDashboard: (next: typeof current) => {
      current = next;
    },
    saveTaskResults: async (updater) => {
      return updater(current.taskResults);
    },
  });

  await actions.updateBrokenLinkSelections(['b']);

  assert.equal(current.taskResults.brokenLinks?.confirmed, false);
  assert.equal(current.taskResults.brokenLinks?.items[0]?.selected, false);
  assert.equal(current.taskResults.brokenLinks?.items[1]?.selected, true);
});

test('createTaskResultSelectionActions updateDuplicateBookmarkSelections 存储失败时不提交内存更新', async () => {
  const dashboard = createMockDashboardData();
  dashboard.taskResults = {
    brokenLinks: null,
    duplicateBookmarks: {
      id: 'dup-1',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-10T00:00:00.000Z',
      total: 2,
      groups: 1,
      confirmed: false,
      items: [
        {
          id: 'group-1',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'a', title: 'A', url: 'https://same.test', parentTitle: 'P', dateAdded: 1, selected: true },
            { id: 'b', title: 'B', url: 'https://same.test', parentTitle: 'P', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
  };
  let current = dashboard;

  const actions = createTaskResultSelectionActions({
    getDashboard: () => current,
    setDashboard: (next: typeof current) => {
      current = next;
    },
    saveTaskResults: async () => {
      throw new Error('save failed');
    },
  });

  await assert.rejects(() => actions.updateDuplicateBookmarkSelections(['b']), /save failed/);
  assert.equal(current.taskResults.duplicateBookmarks?.items[0]?.items[0]?.selected, true);
  assert.equal(current.taskResults.duplicateBookmarks?.items[0]?.items[1]?.selected, false);
});
