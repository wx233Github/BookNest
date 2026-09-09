import test from 'node:test';
import assert from 'node:assert/strict';

import { getBookmarkCountWithFallback, getBookmarkChangeWithFallback } from '../dashboard-runtime-metrics';

test('getBookmarkCountWithFallback 成功时返回递归统计结果', async () => {
  const result = await getBookmarkCountWithFallback({
    getTree: async () => [
      { id: '1', title: '根', children: [{ id: '2', title: 'A', url: 'https://a.com' }] },
      { id: '3', title: 'B', url: 'https://b.com' },
    ],
    fallbackCount: 99,
    onError: () => {
      throw new Error('should not run');
    },
  });

  assert.equal(result, 2);
});

test('getBookmarkCountWithFallback 失败时返回 fallbackCount', async () => {
  const errors: unknown[] = [];
  const result = await getBookmarkCountWithFallback({
    getTree: async () => {
      throw new Error('boom');
    },
    fallbackCount: 7,
    onError: (error) => {
      errors.push(error);
    },
  });

  assert.equal(result, 7);
  assert.equal(errors.length, 1);
});

test('getBookmarkChangeWithFallback 会返回 change/period 并更新 nextPreviousCount', async () => {
  const result = await getBookmarkChangeWithFallback({
    getCurrentCount: async () => 12,
    getLastSyncTime: async () => '2026-04-10T10:00:00.000Z',
    previousCount: null,
    onError: () => {
      throw new Error('should not run');
    },
  });

  assert.deepEqual(result, {
    change: 12,
    period: '上次同步',
    nextPreviousCount: 12,
  });
});

test('getBookmarkChangeWithFallback 失败时返回默认值并保留 previousCount', async () => {
  const errors: unknown[] = [];
  const result = await getBookmarkChangeWithFallback({
    getCurrentCount: async () => {
      throw new Error('boom');
    },
    getLastSyncTime: async () => null,
    previousCount: 5,
    onError: (error) => {
      errors.push(error);
    },
  });

  assert.deepEqual(result, {
    change: 0,
    period: '今天',
    nextPreviousCount: 5,
  });
  assert.equal(errors.length, 1);
});
