import { BROKEN_LINK_CHECK_CONCURRENCY, probeBookmarksWithConcurrency } from '@/lib/broken-link-probe';
import { buildBrokenLinkCheckLogMessage, buildBrokenLinksTaskResult, collectBookmarkLinkCandidates, isProbeableBookmarkUrl } from '@/lib/broken-link-scan';
import { describeError } from '@/lib/logs';
import type { NetworkAdapter } from '@/core/adapters/network';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { DashboardData } from '@/lib/dashboard-types';
import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewProgressUpdate } from '@/lib/suggestion-generation';

export const createBrokenLinkCheckAction = (deps: {
  getTree: () => Promise<BookmarkNode[]>;
  pickScopedNodes: (tree: BookmarkNode[], scopeIds?: string[]) => BookmarkNode[];
  networkAdapter: Pick<NetworkAdapter, 'fetch'>;
  saveTaskResults: (updater: (current: TaskResultsState) => TaskResultsState) => Promise<unknown>;
  getDashboard?: () => DashboardData;
  setDashboard?: (dashboard: DashboardData) => void;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>;
  onProgress?: (state: ReviewProgressUpdate) => void;
  throwIfAborted: (signal?: AbortSignal) => void;
  now?: () => string;
}) => {
  const getNow = deps.now ?? (() => new Date().toISOString());

  return {
    run: async (scopeIds?: string[], signal?: AbortSignal, onProgress?: (state: ReviewProgressUpdate) => void) => {
      const pushProgress = onProgress ?? deps.onProgress;
      try {
        deps.throwIfAborted(signal);
        const tree = await deps.getTree();
        const scopedTree = deps.pickScopedNodes(tree, scopeIds);
        const bookmarks = collectBookmarkLinkCandidates(scopedTree);
        deps.throwIfAborted(signal);
        const probeableBookmarks = bookmarks.filter((bookmark) => isProbeableBookmarkUrl(bookmark.url));
        const skippedBookmarks = bookmarks.length - probeableBookmarks.length;

        pushProgress?.({
          title: '正在检测失效链接',
          logs: [],
          percent: bookmarks.length === 0 ? 100 : Math.min(100, Math.round((skippedBookmarks / Math.max(1, bookmarks.length)) * 100)),
          runtimeCard: {
            title: '正在检测失效链接',
            statusLabel: '运行中',
            progressLabel: null,
            percent: bookmarks.length === 0 ? 100 : Math.min(100, Math.round((skippedBookmarks / Math.max(1, bookmarks.length)) * 100)),
            summaryText: `当前范围 ${bookmarks.length} 条链接`,
            summaryHighlight: `已扫描 ${skippedBookmarks} 条`,
          },
        });

        const brokenItems = await probeBookmarksWithConcurrency(
          deps.networkAdapter,
          probeableBookmarks,
          signal,
          BROKEN_LINK_CHECK_CONCURRENCY,
          (completedCount) => {
            const scannedCount = Math.min(bookmarks.length, completedCount + skippedBookmarks);
            const percent = bookmarks.length === 0 ? 100 : Math.min(100, Math.round((scannedCount / Math.max(1, bookmarks.length)) * 100));
            pushProgress?.({
              title: '正在检测失效链接',
              logs: [`已扫描 ${scannedCount} / ${bookmarks.length} 条链接`],
              percent,
              runtimeCard: {
                title: '正在检测失效链接',
                statusLabel: '运行中',
                progressLabel: null,
                percent,
                summaryText: `当前范围 ${bookmarks.length} 条链接`,
                summaryHighlight: `已扫描 ${scannedCount} 条`,
              },
            });
          }
        );
        const now = getNow();

        const next = await deps.saveTaskResults((current) => ({
          ...current,
          brokenLinks: buildBrokenLinksTaskResult({
            now,
            total: bookmarks.length,
            checked: probeableBookmarks.length,
            brokenItems,
          }),
        }));

        if (deps.getDashboard && deps.setDashboard) {
          deps.setDashboard({
            ...deps.getDashboard(),
            taskResults: next as TaskResultsState,
          });
        }

        try {
          await deps.pushLog(
            buildBrokenLinkCheckLogMessage({
              checked: probeableBookmarks.length,
              flagged: brokenItems.length,
              skipped: skippedBookmarks,
            }),
            brokenItems.length > 0 ? 'warning' : 'info'
          );
        } catch {
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          await deps.pushLog('已取消失效链接检查', 'info');
          throw error;
        }
        await deps.pushLog(`失效链接检查失败: ${describeError(error)}`, 'error');
        throw error;
      }
    },
  };
};
