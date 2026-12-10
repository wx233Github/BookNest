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
    localCount?: number;
    remoteCount?: number;
    /** 纯书签口径（不含文件夹）：同步中心展示的数量都用这个 */
    localBookmarkCount?: number;
    remoteBookmarkCount?: number;
    differences: Array<{
      type: 'added' | 'modified' | 'deleted';
      summary?: string;
      deletedLocally?: boolean;
      /** 基于基线判断这条差异是哪一侧改的：local/remote/both（旧缓存可能没有） */
      side?: 'local' | 'remote' | 'both';
      bookmark: {
        id: string;
        title: string;
        type?: 'bookmark' | 'folder';
        /** 书签地址：差异行用域名缩写代替长标题（文件夹没有） */
        url?: string;
      };
    }>;
  };
  syncState: {
    lastSyncedAt: string | null;
    lastDurationMs?: number;
    progress?: SyncProgress;
  };
  logs: Array<{
    id: string;
    at: string;
    message: string;
    level: 'info' | 'warning' | 'error';
    meta?: { action: 'push' | 'pull' | 'merge'; added?: number; modified?: number; deleted?: number; count?: number; durationMs?: number };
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
