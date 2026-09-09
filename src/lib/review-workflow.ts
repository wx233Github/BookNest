import { createEmptyReviewWorkflow } from '@/lib/dashboard-defaults';
import type { DashboardData } from '@/lib/dashboard-types';

export const buildReviewWorkflow = (
  previous: DashboardData['reviewWorkflow'],
  stage: DashboardData['reviewWorkflow']['stage'],
  nowIso = new Date().toISOString()
): DashboardData['reviewWorkflow'] => {
  if (stage === 'idle') {
    return createEmptyReviewWorkflow();
  }

  if (stage === 'folder_review') {
    return {
      stage,
      stages: {
        folder_review: nowIso,
        global_dedupe: null,
        suggestions_ready: null,
      },
    };
  }

  if (stage === 'global_dedupe') {
    return {
      stage,
      stages: {
        folder_review: previous.stages.folder_review ?? nowIso,
        global_dedupe: nowIso,
        suggestions_ready: null,
      },
    };
  }

  return {
    stage,
    stages: {
      folder_review: previous.stages.folder_review ?? nowIso,
      global_dedupe: previous.stages.global_dedupe ?? nowIso,
      suggestions_ready: nowIso,
    },
  };
};
