import test from 'node:test';
import assert from 'node:assert/strict';

import { runActionWithRefresh } from '../action-refresh-runtime';

test('主动作失败时，即使刷新也失败，仍要把主错误继续抛给上层 UI', async () => {
  await assert.rejects(
    () =>
      runActionWithRefresh({
        action: async () => {
          throw new Error('create backup failed');
        },
        refresh: async () => {
          throw new Error('refresh failed');
        },
      }),
    /create backup failed/
  );
});
