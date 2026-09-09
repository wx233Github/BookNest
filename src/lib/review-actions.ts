import { extensionActionMessages } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';
import { buildReviewWorkflow } from '@/lib/review-workflow';

export const clearDashboardLogs = (dashboard: DashboardData): DashboardData => ({
  ...dashboard,
  logs: [],
});

export const buildResetReviewWorkflowState = (
  dashboard: DashboardData,
  _scopeIds: string[]
): {
  scopeIds: string[];
  reviewWorkflow: DashboardData['reviewWorkflow'];
  logMessage: string;
} => ({
  scopeIds: [],
  reviewWorkflow: buildReviewWorkflow(dashboard.reviewWorkflow, 'idle'),
  logMessage: extensionActionMessages.resetWorkflow,
});
