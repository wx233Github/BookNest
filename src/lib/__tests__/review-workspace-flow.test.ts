import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getReviewConfirmationSelections,
  getReviewIssueGate,
  getReviewWorkspaceNextAction,
  getReviewWorkspaceSteps,
} from '../review-workspace-flow';
import type { TaskResultsState } from '../../core/types/task-results';

const emptyResults: TaskResultsState = {
  brokenLinks: null,
  duplicateBookmarks: null,
};

test('getReviewWorkspaceSteps 只选择整理书签时不强制插入检测任务', () => {
  const steps = getReviewWorkspaceSteps({
    brokenLinks: false,
    duplicateBookmarks: false,
    organizeBookmarks: true,
  });

  assert.deepEqual(steps, ['organizeBookmarks']);
});

test('getReviewIssueGate 只对用户选择过且有结果的检测项要求确认', () => {
  const taskResults: TaskResultsState = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        { id: 'b1', title: 'A', url: 'https://a.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: {
      id: 'dup-1',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 2,
      groups: 1,
      confirmed: false,
      items: [
        {
          id: 'group-1',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'd1', title: 'A', url: 'https://same.test', parentTitle: '书签栏', dateAdded: 1, selected: true },
            { id: 'd2', title: 'A Copy', url: 'https://same.test', parentTitle: '其他书签', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
  };

  assert.deepEqual(getReviewIssueGate(taskResults, {
    brokenLinks: false,
    duplicateBookmarks: true,
    organizeBookmarks: true,
  }), {
    needsConfirmation: true,
    hasBrokenLinksToConfirm: false,
    hasDuplicateBookmarksToConfirm: true,
  });
});

test('getReviewIssueGate 检测无结果或已经确认时不阻止自动整理', () => {
  assert.deepEqual(getReviewIssueGate(emptyResults, {
    brokenLinks: true,
    duplicateBookmarks: true,
    organizeBookmarks: true,
  }), {
    needsConfirmation: false,
    hasBrokenLinksToConfirm: false,
    hasDuplicateBookmarksToConfirm: false,
  });

  assert.deepEqual(getReviewIssueGate({
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: true,
      items: [
        { id: 'b1', title: 'A', url: 'https://a.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  }, {
    brokenLinks: true,
    duplicateBookmarks: false,
    organizeBookmarks: true,
  }), {
    needsConfirmation: false,
    hasBrokenLinksToConfirm: false,
    hasDuplicateBookmarksToConfirm: false,
  });
});

test('getReviewConfirmationSelections 返回当前勾选项，用于直接确认默认选择', () => {
  const taskResults: TaskResultsState = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 2,
      checked: 2,
      flagged: 2,
      confirmed: false,
      items: [
        { id: 'b1', title: 'A', url: 'https://a.test', status: 'broken', message: '404', selected: true },
        { id: 'b2', title: 'B', url: 'https://b.test', status: 'timeout', message: 'timeout', selected: false },
      ],
    },
    duplicateBookmarks: {
      id: 'dup-1',
      type: 'duplicate_bookmarks',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 2,
      groups: 1,
      confirmed: false,
      items: [
        {
          id: 'group-1',
          url: 'https://same.test',
          count: 2,
          items: [
            { id: 'd1', title: 'Keep', url: 'https://same.test', parentTitle: '书签栏', dateAdded: 1, selected: true },
            { id: 'd2', title: 'Delete', url: 'https://same.test', parentTitle: '其他书签', dateAdded: 2, selected: false },
          ],
        },
      ],
    },
  };

  assert.deepEqual(getReviewConfirmationSelections(taskResults, {
    brokenLinks: true,
    duplicateBookmarks: true,
    organizeBookmarks: true,
  }), {
    brokenLinkIds: ['b1'],
    duplicateBookmarkIds: ['d1'],
  });
});

test('getReviewWorkspaceNextAction 在无确认门禁且选择整理时自动继续整理', () => {
  assert.equal(getReviewWorkspaceNextAction(emptyResults, {
    brokenLinks: true,
    duplicateBookmarks: true,
    organizeBookmarks: true,
  }), 'organize');

  assert.equal(getReviewWorkspaceNextAction(emptyResults, {
    brokenLinks: false,
    duplicateBookmarks: false,
    organizeBookmarks: true,
  }), 'organize');
});

test('getReviewWorkspaceNextAction 有未确认问题时先停下确认，只检测时确认后结束', () => {
  const taskResults: TaskResultsState = {
    brokenLinks: {
      id: 'broken-1',
      type: 'broken_links',
      createdAt: '2026-04-25T00:00:00.000Z',
      total: 1,
      checked: 1,
      flagged: 1,
      confirmed: false,
      items: [
        { id: 'b1', title: 'A', url: 'https://a.test', status: 'broken', message: '404', selected: true },
      ],
    },
    duplicateBookmarks: null,
  };

  assert.equal(getReviewWorkspaceNextAction(taskResults, {
    brokenLinks: true,
    duplicateBookmarks: false,
    organizeBookmarks: true,
  }), 'confirm');

  assert.equal(getReviewWorkspaceNextAction(taskResults, {
    brokenLinks: false,
    duplicateBookmarks: false,
    organizeBookmarks: false,
  }), 'idle');
});
