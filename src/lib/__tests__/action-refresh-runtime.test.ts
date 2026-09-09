import test from 'node:test';
import assert from 'node:assert/strict';

import { runActionWithRefresh } from '../action-refresh-runtime';

test('主动作成功时，刷新失败不应改写主结果', async () => {
  const calls: string[] = [];
  const refreshErrors: unknown[] = [];

  const result = await runActionWithRefresh({
    action: async () => {
      calls.push('action');
      return 'done';
    },
    refresh: async () => {
      calls.push('refresh');
      throw new Error('refresh failed');
    },
    onRefreshError: (error) => {
      refreshErrors.push(error);
    },
  });

  assert.equal(result, 'done');
  assert.deepEqual(calls, ['action', 'refresh']);
  assert.equal(refreshErrors.length, 1);
  assert.equal((refreshErrors[0] as Error).message, 'refresh failed');
});

test('主动作失败时，刷新成功后仍应抛出主错误', async () => {
  const calls: string[] = [];
  const actionErrors: unknown[] = [];

  await assert.rejects(
    () =>
      runActionWithRefresh({
        action: async () => {
          calls.push('action');
          throw new Error('action failed');
        },
        refresh: async () => {
          calls.push('refresh');
        },
        onActionError: (error) => {
          actionErrors.push(error);
        },
      }),
    /action failed/
  );

  assert.deepEqual(calls, ['action', 'refresh']);
  assert.equal(actionErrors.length, 1);
  assert.equal((actionErrors[0] as Error).message, 'action failed');
});

test('主动作和刷新都失败时，仍应保留主错误并单独上报刷新失败', async () => {
  const actionErrors: unknown[] = [];
  const refreshReports: Array<{ error: unknown; actionError: unknown }> = [];

  await assert.rejects(
    () =>
      runActionWithRefresh({
        action: async () => {
          throw new Error('action failed');
        },
        refresh: async () => {
          throw new Error('refresh failed');
        },
        onActionError: (error) => {
          actionErrors.push(error);
        },
        onRefreshError: (error, context) => {
          refreshReports.push({ error, actionError: context.actionError });
        },
      }),
    /action failed/
  );

  assert.equal(actionErrors.length, 1);
  assert.equal((actionErrors[0] as Error).message, 'action failed');
  assert.equal(refreshReports.length, 1);
  assert.equal((refreshReports[0].error as Error).message, 'refresh failed');
  assert.equal((refreshReports[0].actionError as Error).message, 'action failed');
});
