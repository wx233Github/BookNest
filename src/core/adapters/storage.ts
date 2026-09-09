import type { SettingsData, BackupConfig } from '../types';
import type { AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '../types/auto-organize';
import type { ActionableSuggestion } from '../types/suggestion';
import type { TaskResultsState } from '../types/task-results';

export interface StorageAdapter {
  getSettings(): Promise<SettingsData | null>;
  setSettings(settings: SettingsData): Promise<void>;
  
  getBackupConfig(): Promise<BackupConfig>;
  setBackupConfig(config: BackupConfig): Promise<void>;
  
  getLastSyncTime(): Promise<string | null>;
  setLastSyncTime(time: string): Promise<void>;
  
  getLastBackupTime(): Promise<string | null>;
  setLastBackupTime(time: string): Promise<void>;
  
  getLocalBookmarks(): Promise<Record<string, unknown> | null>;
  setLocalBookmarks(bookmarks: Record<string, unknown>): Promise<void>;
  
  getDeviceId(): Promise<string>;
  
  getLogs(): Promise<Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }>>;
  setLogs(logs: Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }>): Promise<void>;
  clearLogs(): Promise<void>;

  getSuggestions(): Promise<ActionableSuggestion[]>;
  setSuggestions(suggestions: ActionableSuggestion[]): Promise<void>;
  clearSuggestions(): Promise<void>;

  getAutoOrganizeSuggestions(): Promise<AutoOrganizeSuggestion[]>;
  setAutoOrganizeSuggestions(suggestions: AutoOrganizeSuggestion[]): Promise<void>;

  getAutoOrganizeRecentFolder(): Promise<AutoOrganizeRecentFolder | null>;
  setAutoOrganizeRecentFolder(folder: AutoOrganizeRecentFolder | null): Promise<void>;

  getTaskResults(): Promise<TaskResultsState>;
  setTaskResults(results: TaskResultsState): Promise<void>;
  clearTaskResults(): Promise<void>;
  
  clear(): Promise<void>;
}
