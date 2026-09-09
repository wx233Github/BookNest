import test from 'node:test';
import assert from 'node:assert/strict';

import type { NetworkAdapter } from '../../core/adapters/network';
import { createAbortError, probeBookmarkUrl, probeBookmarksWithConcurrency } from '../broken-link-probe';

const createResponse = (status: number) => new Response(null, { status });

const createNetworkAdapter = (fetchImpl: NetworkAdapter['fetch']): NetworkAdapter => ({
  fetch: fetchImpl,
  get: async () => createResponse(200),
  post: async () => createResponse(200),
  put: async () => createResponse(200),
  delete: async () => createResponse(200),
  head: async () => ({}),
});

test('probeBookmarkUrl: HEAD 成功时直接返回，不回退 GET', async () => {
  const calls: string[] = [];
  const networkAdapter = createNetworkAdapter(async (_url, options) => {
    calls.push(String(options?.method || 'GET'));
    return createResponse(200);
  });

  const result = await probeBookmarkUrl(networkAdapter, 'https://a.com');

  assert.deepEqual(result, {
    ok: true,
    status: 'broken',
    statusCode: 200,
    message: '链接可访问',
  });
  assert.deepEqual(calls, ['HEAD']);
});

test('probeBookmarkUrl: HEAD 405 时回退 GET', async () => {
  const calls: string[] = [];
  const networkAdapter = createNetworkAdapter(async (_url, options) => {
    const method = String(options?.method || 'GET');
    calls.push(method);
    return method === 'HEAD' ? createResponse(405) : createResponse(404);
  });

  const result = await probeBookmarkUrl(networkAdapter, 'https://a.com');

  assert.deepEqual(calls, ['HEAD', 'GET']);
  assert.deepEqual(result, {
    ok: false,
    status: 'broken',
    statusCode: 404,
    message: '链接异常（404）',
  });
});

test('probeBookmarkUrl: 401/403/5xx 会映射对应状态', async () => {
  const statuses = [401, 403, 500] as const;
  const expected = ['unauthorized', 'forbidden', 'server_error'] as const;

  for (let index = 0; index < statuses.length; index += 1) {
    const status = statuses[index]!;
    const networkAdapter = createNetworkAdapter(async () => createResponse(status));

    const result = await probeBookmarkUrl(networkAdapter, 'https://a.com');
    assert.equal(result.ok, false);
    assert.equal(result.status, expected[index]);
    assert.equal(result.statusCode, status);
  }
});

test('probeBookmarkUrl: 外部 signal 取消时抛 AbortError', async () => {
  const controller = new AbortController();
  const networkAdapter = createNetworkAdapter(async (_url, options) => {
    controller.abort();
    options?.signal?.throwIfAborted?.();
    throw createAbortError();
  });

  await assert.rejects(
    () => probeBookmarkUrl(networkAdapter, 'https://a.com', controller.signal),
    (error: unknown) => error instanceof DOMException && error.name === 'AbortError'
  );
});

test('probeBookmarksWithConcurrency: 只返回异常项并保持原顺序', async () => {
  const networkAdapter = createNetworkAdapter(async (url, options) => {
    if (String(options?.method) === 'HEAD') {
      if (url.includes('1')) {
        return createResponse(404);
      }
      if (url.includes('2')) {
        return createResponse(200);
      }
      return createResponse(500);
    }
    return createResponse(404);
  });

  const result = await probeBookmarksWithConcurrency(
    networkAdapter,
    [
      { id: '1', title: 'A', url: 'https://1.com' },
      { id: '2', title: 'B', url: 'https://2.com' },
      { id: '3', title: 'C', url: 'https://3.com' },
    ],
    undefined,
    2
  );

  assert.deepEqual(result.map((item) => ({ id: item.id, status: item.status })), [
    { id: '1', status: 'broken' },
    { id: '3', status: 'server_error' },
  ]);
  assert.deepEqual(result.map((item) => item.selected), [true, true]);
});
