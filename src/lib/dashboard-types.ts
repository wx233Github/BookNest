import type { SettingsData } from '@/core/types/settings';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { TaskResultsState } from '@/core/types/task-results';
import type { SyncProgress } from '@/core/types/sync';

export type DashboardData = {
  snapshot: {
    counts: {
      bookmarks: number;
    };
  };
  localChange: {
    change: number;
    period: string;
  };
  compare: {
    status: 'in_sync' | 'remote_ahead' | 'local_ahead' | 'remote_missing' | 'conflict' | 'not_configured' | 'remote_error';
    remoteManifest?: {
      bookmarkCount: number;
      schemaVersion?: 'v1' | 'v2';
    };
    differences: Array<{
      type: 'added' | 'modified' | 'deleted';
      summary?: string;
      bookmark: {
        id: string;
        title: string;
        type?: 'bookmark' | 'folder';
      };
    }>;
  };
  syncState: {
    lastSyncedAt: string | null;
    progress?: SyncProgress;
  };
  backups: Array<{
    id: string;
    createdAt: string;
    size?: number;
    permanent?: boolean;
  }>;
  logs: Array<{
    id: string;
    at: string;
    message: string;
    level: 'info' | 'warning' | 'error';
  }>;
  reviewWorkflow: {
    stage: 'idle' | 'folder_review' | 'global_dedupe' | 'suggestions_ready';
    stages: {
      folder_review: string | null;
      global_dedupe: string | null;
      suggestions_ready: string | null;
    };
  };
  suggestions: ActionableSuggestion[];
  taskResults: TaskResultsState;
  settings: SettingsData;
};

export type { SettingsData };
