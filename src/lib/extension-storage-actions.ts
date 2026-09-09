import { appendLogEntry } from '@/lib/logs';
import type { TaskResultsState } from '@/core/types/task-results';
import type { DashboardData } from '@/lib/dashboard-types';

export const createEmptyTaskResults = (): TaskResultsState => ({
  brokenLinks: null,
  duplicateBookmarks: null,
});

export const createExtensionStorageActions = (deps: {
  storageAdapter: {
    getLogs: () => Promise<DashboardData['logs']>;
    setLogs: (logs: DashboardData['logs']) => Promise<void>;
    clearSuggestions: () => Promise<void>;
    getTaskResults: () => Promise<TaskResultsState>;
    setTaskResults: (state: TaskResultsState) => Promise<void>;
  };
  onLoadTaskResultsError?: (error: unknown) => void;
  initialLogSeed?: number;
}) => {
  let logSeed = deps.initialLogSeed ?? 100;

  const readTaskResults = async () => {
    try {
      return await deps.storageAdapter.getTaskResults();
    } catch (error) {
      deps.onLoadTaskResultsError?.(error);
      return createEmptyTaskResults();
    }
  };

  return {
    pushLog: async (
      message: string,
      level: DashboardData['logs'][number]['level'] = 'info',
    ) => {
      const newLog = {
        id: `log-${logSeed++}`,
        at: new Date().toISOString(),
        message,
        level,
      };

      const logs = await deps.storageAdapter.getLogs();
      const updatedLogs = appendLogEntry(logs, newLog);
      await deps.storageAdapter.setLogs(updatedLogs);
    },
    clearSuggestions: async () => {
      await deps.storageAdapter.clearSuggestions();
    },
    loadTaskResults: async () => {
      return readTaskResults();
    },
    saveTaskResults: async (
      updater: (current: TaskResultsState) => TaskResultsState,
    ) => {
      const current = await readTaskResults();
      const next = updater(current);
      await deps.storageAdapter.setTaskResults(next);
      return next;
    },
  };
};
