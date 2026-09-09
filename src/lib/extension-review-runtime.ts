import { buildReviewWorkflow } from '@/lib/review-workflow';
import type { DashboardData } from '@/lib/dashboard-types';
import type { ReviewProgressUpdate } from '@/lib/suggestion-generation';
import type { ActionableSuggestion } from '@/core/types/suggestion';

export const createExtensionReviewRuntime = (deps: {
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  clearSuggestions: () => Promise<void>;
  getSuggestions: () => Promise<ActionableSuggestion[]>;
  restoreSuggestions: (suggestions: ActionableSuggestion[]) => Promise<void>;
}) => {
  let activeReviewScopeIds: string[] = [];
  let suggestionAbortController: AbortController | null = null;

  return {
    getScopeIds: () => activeReviewScopeIds,
    setScopeIds: (scopeIds: string[]) => {
      activeReviewScopeIds = scopeIds;
    },
    setAbortController: (controller: AbortController | null) => {
      suggestionAbortController = controller;
    },
    cancelSuggestionGeneration: () => {
      suggestionAbortController?.abort();
    },
    updateReviewStage: (stage: DashboardData['reviewWorkflow']['stage']) => {
      const dashboard = deps.getDashboard();
      deps.setDashboard({
        ...dashboard,
        reviewWorkflow: buildReviewWorkflow(dashboard.reviewWorkflow, stage),
      });
    },
    rerunSuggestions: async (
      runSuggestions: (
        signal?: AbortSignal,
        onProgress?: (state: ReviewProgressUpdate) => void,
      ) => Promise<void>,
      signal?: AbortSignal,
      onProgress?: (state: ReviewProgressUpdate) => void,
    ) => {
      const previousSuggestions = await deps.getSuggestions();
      await deps.clearSuggestions();
      const dashboard = deps.getDashboard();
      const previousReviewWorkflow = dashboard.reviewWorkflow;
      deps.setDashboard({
        ...dashboard,
        reviewWorkflow: buildReviewWorkflow(dashboard.reviewWorkflow, 'folder_review'),
      });
      try {
        await runSuggestions(signal, onProgress);
      } catch (error) {
        await deps.restoreSuggestions(previousSuggestions);
        deps.setDashboard({
          ...deps.getDashboard(),
          reviewWorkflow: previousReviewWorkflow,
        });
        throw error;
      }
    },
  };
};
