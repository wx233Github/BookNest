import { prepareFolderReviewStart, prepareGlobalReviewStart } from '@/lib/review-start';
import { describeError } from '@/lib/logs';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { DashboardData } from '@/lib/dashboard-types';

export const createReviewStartEntryActions = (deps: {
  clearSuggestions: () => Promise<void>;
  getSuggestions: () => Promise<ActionableSuggestion[]>;
  restoreSuggestions: (suggestions: ActionableSuggestion[]) => Promise<void>;
  setCurrentSuggestions?: (suggestions: ActionableSuggestion[]) => void;
  getTree: () => Promise<BookmarkNode[]>;
  getScopeIds: () => string[];
  setScopeIds: (scopeIds: string[]) => void;
  updateReviewStage: (stage: DashboardData['reviewWorkflow']['stage']) => void;
  prepareFolderReviewStart?: typeof prepareFolderReviewStart;
  prepareGlobalReviewStart?: typeof prepareGlobalReviewStart;
  throwIfAborted: (signal?: AbortSignal) => void;
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
}) => {
  const runFolderReviewStart = deps.prepareFolderReviewStart ?? prepareFolderReviewStart;
  const runGlobalReviewStart = deps.prepareGlobalReviewStart ?? prepareGlobalReviewStart;

  return {
    startFolderReview: async (scopeIds?: string[], signal?: AbortSignal) => {
      const previousSuggestions = await deps.getSuggestions();
      try {
        deps.throwIfAborted(signal);
        await deps.clearSuggestions();
        deps.setCurrentSuggestions?.([]);
        const tree = await deps.getTree();
        const nextState = runFolderReviewStart({
          tree,
          scopeIds,
          throwIfAborted: () => deps.throwIfAborted(signal),
        });
        deps.setScopeIds(nextState.scopeIds);
        deps.updateReviewStage(nextState.stage);
      } catch (error) {
        await deps.restoreSuggestions(previousSuggestions);
        deps.setCurrentSuggestions?.(previousSuggestions);
        if (error instanceof DOMException && error.name === 'AbortError') {
          await deps.pushLog('已取消整理书签执行', 'info');
          throw error;
        }
        await deps.pushLog(`分析失败: ${describeError(error)}`, 'error');
        throw error;
      }
    },
    startGlobalReview: async () => {
      const previousSuggestions = await deps.getSuggestions();
      try {
        await deps.clearSuggestions();
        deps.setCurrentSuggestions?.([]);
        const tree = await deps.getTree();
        const nextState = runGlobalReviewStart({
          tree,
          scopeIds: deps.getScopeIds(),
        });
        deps.updateReviewStage(nextState.stage);
      } catch (error) {
        await deps.restoreSuggestions(previousSuggestions);
        deps.setCurrentSuggestions?.(previousSuggestions);
        await deps.pushLog(`分析失败: ${describeError(error)}`, 'error');
        throw error;
      }
    },
  };
};
