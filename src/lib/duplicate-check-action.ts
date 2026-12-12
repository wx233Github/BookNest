import { buildDuplicateCheckLogMessage, buildDuplicateCheckTaskResult } from '@/lib/duplicate-check';
import { buildDuplicateCheckSummary, collectDuplicateBookmarkMap } from '@/lib/duplicate-scan';
import { describeError } from '@/lib/logs';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { DashboardData } from '@/lib/dashboard-types';
import type { TaskResultsState } from '@/core/types/task-results';
import type { ReviewProgressUpdate } from '@/lib/suggestion-generation';

export const createDuplicateCheckAction = (deps: {
  getTree: () => Promise<BookmarkNode[]>;
  pickScopedNodes: (tree: BookmarkNode[], scopeIds?: string[]) => BookmarkNode[];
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
        const totalBookmarks = scopedTree.reduce((count, node) => {
          const stack = [node];
          let next = count;
          while (stack.length > 0) {
            const current = stack.pop();
            if (!current) continue;
            if (current.url) next += 1;
            if (current.children) stack.push(...current.children);
          }
          return next;
        }, 0);
        pushProgress?.({
          title: '正在检测重复书签',
          logs: [],
          percent: 0,
          runtimeCard: {
            title: '正在检测重复书签',
            statusLabel: '运行中',
            progressLabel: null,
            percent: 0,
            summaryText: `当前范围 ${totalBookmarks} 条书签`,
            summaryHighlight: '已扫描 0 条',
          },
        });
        const urlMap = collectDuplicateBookmarkMap(scopedTree, (visitedCount) => {
          deps.throwIfAborted(signal);
          const percent = totalBookmarks === 0 ? 100 : Math.min(100, Math.round((visitedCount / Math.max(1, totalBookmarks)) * 100));
          pushProgress?.({
            title: '正在检测重复书签',
            logs: [`已扫描 ${visitedCount} / ${totalBookmarks} 条书签`],
            percent,
            runtimeCard: {
              title: '正在检测重复书签',
              statusLabel: '运行中',
              progressLabel: null,
              percent,
              summaryText: `当前范围 ${totalBookmarks} 条书签`,
              summaryHighlight: `已扫描 ${visitedCount} 条`,
            },
          });
        });
        deps.throwIfAborted(signal);
        const { duplicateGroups, duplicateItems, results } = buildDuplicateCheckSummary(urlMap);
        const now = getNow();

        pushProgress?.({
          title: '正在检测重复书签',
          logs: [`已发现 ${duplicateGroups} 组重复书签`],
          percent: 100,
          runtimeCard: {
            title: '正在检测重复书签',
            statusLabel: '运行中',
            progressLabel: null,
            percent: 100,
            summaryText: `当前范围 ${totalBookmarks} 条书签`,
            summaryHighlight: `已发现 ${duplicateGroups} 组`,
          },
        });

        const next = await deps.saveTaskResults((current) => ({
          ...current,
          duplicateBookmarks: buildDuplicateCheckTaskResult({
            now,
            duplicateGroups,
            duplicateItems,
            results,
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
            buildDuplicateCheckLogMessage({ duplicateGroups, duplicateItems }),
            duplicateGroups > 0 ? 'warning' : 'info'
          );
        } catch {
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          await deps.pushLog('已取消重复书签检查', 'info');
          throw error;
        }
        await deps.pushLog(`检查失败: ${describeError(error)}`, 'error');
        throw error;
      }
    },
  };
};
