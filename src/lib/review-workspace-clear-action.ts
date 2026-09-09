import { buildResetReviewWorkflowState } from '@/lib/review-actions';
import type { TaskResultsState } from '@/core/types/task-results';
import type { DashboardData } from '@/lib/dashboard-types';

export const createReviewWorkspaceClearAction = (deps: {
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  getScopeIds: () => string[];
  setScopeIds: (scopeIds: string[]) => void;
  getSuggestions: () => Promise<DashboardData['suggestions']>;
  clearSuggestions: () => Promise<void>;
  restoreSuggestions: (suggestions: DashboardData['suggestions']) => Promise<void>;
  loadTaskResults: () => Promise<TaskResultsState>;
  clearTaskResults: () => Promise<void>;
  restoreTaskResults: (state: TaskResultsState) => Promise<void>;
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
  buildNextState?: typeof buildResetReviewWorkflowState;
}) => {
  const buildNextState = deps.buildNextState ?? buildResetReviewWorkflowState;
  const runNonCriticalEffect = async (effect: () => Promise<void>) => {
    try {
      await effect();
    } catch {
      return;
    }
  };

  return {
    run: async () => {
      const previousDashboard = deps.getDashboard();
      const previousScopeIds = deps.getScopeIds();
      const previousSuggestions = await deps.getSuggestions();
      const previousTaskResults = await deps.loadTaskResults();
      const nextState = buildNextState(previousDashboard, previousScopeIds);

      try {
        await deps.clearSuggestions();
        await deps.clearTaskResults();
        deps.setScopeIds(nextState.scopeIds);
        deps.setDashboard({
          ...deps.getDashboard(),
          suggestions: [],
          reviewWorkflow: nextState.reviewWorkflow,
          taskResults: { brokenLinks: null, duplicateBookmarks: null },
        });
      } catch (error) {
        await Promise.allSettled([
          deps.restoreSuggestions(previousSuggestions),
          deps.restoreTaskResults(previousTaskResults),
        ]);
        deps.setScopeIds(previousScopeIds);
        deps.setDashboard(previousDashboard);
        throw error;
      }

      await runNonCriticalEffect(() => deps.pushLog(nextState.logMessage, 'info'));
    },
  };
};
