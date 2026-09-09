import { clearDashboardLogs } from '@/lib/review-actions';
import type { DashboardData } from '@/lib/dashboard-types';

const clearDashboardTaskResults = (dashboard: DashboardData): DashboardData => ({
  ...dashboard,
  taskResults: {
    brokenLinks: null,
    duplicateBookmarks: null,
  },
});

export const createReviewEntryActions = (deps: {
  getDashboard: () => DashboardData;
  setDashboard: (dashboard: DashboardData) => void;
  clearLogsInStorage: () => Promise<void>;
  clearTaskResultsInStorage: () => Promise<void>;
}) => ({
  clearLogs: async () => {
    await deps.clearLogsInStorage();
    deps.setDashboard(clearDashboardLogs(deps.getDashboard()));
  },
  clearTaskResults: async () => {
    await deps.clearTaskResultsInStorage();
    deps.setDashboard(clearDashboardTaskResults(deps.getDashboard()));
  },
});
