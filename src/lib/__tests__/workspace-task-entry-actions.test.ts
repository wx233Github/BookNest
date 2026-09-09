import test from 'node:test';
import assert from 'node:assert/strict';

import { createWorkspaceTaskEntryActions } from '../workspace-task-entry-actions';

test('createWorkspaceTaskEntryActions cancelWorkspaceTasks 先 abort 和更新文案，再尝试刷新', async () => {
  const calls: string[] = [];

  const actions = createWorkspaceTaskEntryActions({
    abortWorkspaceTasks: () => {
      calls.push('abort');
    },
    markCancelling: () => {
      calls.push('markCancelling');
    },
    refreshAfterCancel: async () => {
      calls.push('refresh');
    },
  });

  await actions.cancelWorkspaceTasks();

  assert.deepEqual(calls, ['abort', 'markCancelling', 'refresh']);
});

test('createWorkspaceTaskEntryActions cancelWorkspaceTasks 刷新失败时不把取消动作伪装成失败', async () => {
  const calls: string[] = [];

  const actions = createWorkspaceTaskEntryActions({
    abortWorkspaceTasks: () => {
      calls.push('abort');
    },
    markCancelling: () => {
      calls.push('markCancelling');
    },
    refreshAfterCancel: async () => {
      calls.push('refresh');
      throw new Error('refresh failed');
    },
  });

  await assert.doesNotReject(() => actions.cancelWorkspaceTasks());
  assert.deepEqual(calls, ['abort', 'markCancelling', 'refresh']);
});
