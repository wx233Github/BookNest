import { normalizeBrokenLinkSelections, normalizeDuplicateSelections } from '@/lib/task-result-selections';
import type { DashboardData } from '@/lib/dashboard-types';
import type { TaskResultsState } from '@/core/types/task-results';

export const createTaskResultSelectionActions = (deps: {
  saveTaskResults: (
    updater: (current: TaskResultsState) => TaskResultsState,
  ) => Promise<TaskResultsState>;
  getDashboard?: () => DashboardData;
  setDashboard?: (dashboard: DashboardData) => void;
  normalizeBrokenLinkSelections?: typeof normalizeBrokenLinkSelections;
  normalizeDuplicateSelections?: typeof normalizeDuplicateSelections;
}) => ({
  updateBrokenLinkSelections: async (selectedIds: string[], options?: { markConfirmed?: boolean }) => {
    const next = await deps.saveTaskResults((current) => {
      return (deps.normalizeBrokenLinkSelections ?? normalizeBrokenLinkSelections)(current, selectedIds, options?.markConfirmed ?? false);
    });
    if (deps.getDashboard && deps.setDashboard) {
      deps.setDashboard({
        ...deps.getDashboard(),
        taskResults: next,
      });
    }
  },
  updateDuplicateBookmarkSelections: async (selectedIds: string[], options?: { markConfirmed?: boolean }) => {
    const next = await deps.saveTaskResults((current) => {
      return (deps.normalizeDuplicateSelections ?? normalizeDuplicateSelections)(current, selectedIds, options?.markConfirmed ?? false);
    });
    if (deps.getDashboard && deps.setDashboard) {
      deps.setDashboard({
        ...deps.getDashboard(),
        taskResults: next,
      });
    }
  },
});
