import test from 'node:test';
import assert from 'node:assert/strict';

import { createPageEntryActions } from '../page-entry-actions';

test('createPageEntryActions openReviewHistory 直接导航，不依赖前置刷新成功', async () => {
  const calls: string[] = [];

  const actions = createPageEntryActions({
    navigateToReview: async () => {},
    navigateToLogs: () => {
      calls.push('navigate');
    },
  });

  await actions.openReviewHistory();

  assert.deepEqual(calls, ['navigate']);
});

test('createPageEntryActions openReview 会先清空工作区，再导航', async () => {
  const calls: string[] = [];

  const actions = createPageEntryActions({
    clearReviewWorkspace: async () => {
      calls.push('clearReviewWorkspace');
    },
    navigateToReview: async () => {
      calls.push('navigateToReview');
    },
    navigateToLogs: () => {},
  });

  await actions.openReview();

  assert.deepEqual(calls, ['clearReviewWorkspace', 'navigateToReview']);
});

test('createPageEntryActions openSettings 在 runtime.openOptionsPage 失败时会回退到页面导航', async () => {
  const calls: string[] = [];

  const actions = createPageEntryActions({
    navigateToReview: async () => {},
    navigateToLogs: () => {},
    openOptionsPage: async () => {
      calls.push('openOptionsPage');
      throw new Error('runtime failed');
    },
    navigateToSettings: () => {
      calls.push('navigateToSettings');
    },
  });

  await actions.openSettings();

  assert.deepEqual(calls, ['openOptionsPage', 'navigateToSettings']);
});
