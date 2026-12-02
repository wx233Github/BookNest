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

  /** 上次成功同步的基线快照（用于三向合并识别删除）；可选，测试假适配器可不实现 */
  getSyncBaseline?(): Promise<Record<string, unknown> | null>;
  setSyncBaseline?(baseline: Record<string, unknown>): Promise<void>;
  /** 本地书签被整体改写（清空、导入、恢复）后必须清掉旧基线，否则会被读成整批删除 */
  clearSyncBaseline?(): Promise<void>;
  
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
