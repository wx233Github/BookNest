import type { NetworkAdapter } from '@/core/adapters/network';
import type { BrokenLinkResultItem } from '@/core/types/task-results';

export const createAbortError = () => new DOMException('用户已取消执行', 'AbortError');

export const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) {
    throw createAbortError();
  }
};

const classifyProbeResponse = (
  response: Response
): { ok: boolean; status: BrokenLinkResultItem['status']; statusCode?: number; message: string } => {
  if (response.ok || (response.status >= 300 && response.status < 400)) {
    return { ok: true, status: 'broken', statusCode: response.status, message: '链接可访问' };
  }

  if (response.status === 401) {
    return { ok: false, status: 'unauthorized', statusCode: response.status, message: '需要认证（401）' };
  }

  if (response.status === 403) {
    return { ok: false, status: 'forbidden', statusCode: response.status, message: '拒绝访问（403）' };
  }

  if (response.status >= 500) {
    return { ok: false, status: 'server_error', statusCode: response.status, message: `服务器错误（${response.status}）` };
  }

  return { ok: false, status: 'broken', statusCode: response.status, message: `链接异常（${response.status}）` };
};

export const probeBookmarkUrl = async (
  networkAdapter: Pick<NetworkAdapter, 'fetch'>,
  url: string,
  signal?: AbortSignal
): Promise<{ ok: boolean; status: BrokenLinkResultItem['status']; statusCode?: number; message: string }> => {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 8000);
  let cancelledBySignal = false;

  const handleAbort = () => {
    cancelledBySignal = true;
    controller.abort();
  };

  signal?.addEventListener('abort', handleAbort, { once: true });

  try {
    const headResponse = await networkAdapter.fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });

    if (headResponse.ok || (headResponse.status >= 400 && headResponse.status !== 403 && headResponse.status !== 405)) {
      return classifyProbeResponse(headResponse);
    }

    const getResponse = await networkAdapter.fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });

    return classifyProbeResponse(getResponse);
  } catch (error) {
    if (cancelledBySignal || signal?.aborted) {
      throw createAbortError();
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, status: 'timeout', message: '请求超时' };
    }

    return { ok: false, status: 'network_error', message: error instanceof Error ? error.message : '网络请求失败' };
  } finally {
    signal?.removeEventListener('abort', handleAbort);
    globalThis.clearTimeout(timeout);
  }
};

export const BROKEN_LINK_CHECK_CONCURRENCY = 8;

export const probeBookmarksWithConcurrency = async (
  networkAdapter: Pick<NetworkAdapter, 'fetch'>,
  bookmarks: Array<{ id: string; title: string; url: string }>,
  signal?: AbortSignal,
  concurrency = BROKEN_LINK_CHECK_CONCURRENCY,
  onProgress?: (completedCount: number) => void
) => {
  const flagged: Array<BrokenLinkResultItem & { order: number }> = [];
  let cursor = 0;
  let completedCount = 0;

  const workers = Array.from({ length: Math.min(concurrency, bookmarks.length) }, async () => {
    while (true) {
      throwIfAborted(signal);

      const index = cursor;
      cursor += 1;

      if (index >= bookmarks.length) {
        return;
      }

      const bookmark = bookmarks[index];
      const result = await probeBookmarkUrl(networkAdapter, bookmark.url, signal);

      if (!result.ok) {
        flagged.push({
          order: index,
          id: bookmark.id,
          title: bookmark.title,
          url: bookmark.url,
          status: result.status,
          statusCode: result.statusCode,
          message: result.message,
          selected: true,
        });
      }

      completedCount += 1;
      onProgress?.(completedCount);
    }
  });

  await Promise.all(workers);

  return flagged.sort((a, b) => a.order - b.order).map(({ order: _order, ...item }) => item);
};
