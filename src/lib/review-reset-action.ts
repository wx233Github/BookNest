import { buildResetReviewWorkflowState } from '@/lib/review-actions';
import type { DashboardData } from '@/lib/dashboard-types';

export const createReviewResetAction = (deps: {
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  getScopeIds: () => string[];
  setScopeIds: (scopeIds: string[]) => void;
  buildNextState?: typeof buildResetReviewWorkflowState;
  clearSuggestions: () => Promise<void>;
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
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
      const nextState = buildNextState(deps.getDashboard(), deps.getScopeIds());
      await deps.clearSuggestions();
      deps.setScopeIds(nextState.scopeIds);
      deps.setDashboard({
        ...deps.getDashboard(),
        suggestions: [],
        reviewWorkflow: nextState.reviewWorkflow,
      });
      await runNonCriticalEffect(() => deps.pushLog(nextState.logMessage, 'info'));
    },
  };
};
