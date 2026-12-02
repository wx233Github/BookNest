import type { StorageAdapter } from './storage';
import type { BackupConfig, SettingsData } from '../types/settings';
import type { AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '../types/auto-organize';
import type { ActionableSuggestion } from '../types/suggestion';
import type { TaskResultsState } from '../types/task-results';
import type { ExtensionLogMeta } from '@/lib/logs';
import { STORAGE_KEYS } from '../../platforms/shared/storage-keys';
import {
  createEmptyTaskResults,
  normalizeAutoOrganizeRecentFolder,
  normalizeAutoOrganizeSuggestion,
  normalizeSuggestions,
  normalizeTaskResults,
} from '../../platforms/shared/normalize';
import { pruneLogs } from '../../lib/logs';

type LogEntry = { id: string; at: string; message: string; level: 'info' | 'warning' | 'error'; meta?: ExtensionLogMeta };

/**
 * 各浏览器存储 API 的最小差异面：读、写、清空，外加设备 id 前缀。
 * Chrome 的回调式 storage 在各自文件里包成 Promise 后传进来，Firefox 直接传 promise API。
 */
export type StorageDriver = {
  read: (keys: string | string[]) => Promise<Record<string, unknown>>;
  write: (values: Record<string, unknown>) => Promise<void>;
  clear: () => Promise<void>;
  /** 设备 id 前缀，区分不同浏览器的本地数据 */
  devicePrefix: string;
};

/**
 * 存储适配器的共用实现：默认值、legacy 字段迁移、日志保留策略都只写在这里。
 * 平台适配器只提供 StorageDriver，不再各抄一遍这些规则。
 */
export class BaseStorageAdapter implements StorageAdapter {
  constructor(private readonly driver: StorageDriver) {}

  async getSettings(): Promise<SettingsData | null> {
    const result = await this.driver.read(STORAGE_KEYS.SETTINGS);
    return (result[STORAGE_KEYS.SETTINGS] as SettingsData) ?? null;
  }

  async setSettings(settings: SettingsData): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.SETTINGS]: settings });
  }

  async getBackupConfig(): Promise<BackupConfig> {
    const result = await this.driver.read(STORAGE_KEYS.BACKUP_CONFIG);
    return (result[STORAGE_KEYS.BACKUP_CONFIG] as BackupConfig) || {
      retention: 10,
      fullSyncInterval: 7,
      backupOnSync: true,
    };
  }

  async setBackupConfig(config: BackupConfig): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.BACKUP_CONFIG]: config });
  }

  async getLastSyncTime(): Promise<string | null> {
    const result = await this.driver.read(STORAGE_KEYS.LAST_SYNC);
    return (result[STORAGE_KEYS.LAST_SYNC] as string) ?? null;
  }

  async setLastSyncTime(time: string): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.LAST_SYNC]: time });
  }

  async getLastBackupTime(): Promise<string | null> {
    const result = await this.driver.read(STORAGE_KEYS.LAST_BACKUP);
    return (result[STORAGE_KEYS.LAST_BACKUP] as string) ?? null;
  }

  async setLastBackupTime(time: string): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.LAST_BACKUP]: time });
  }

  async getLocalBookmarks(): Promise<Record<string, unknown> | null> {
    const result = await this.driver.read(STORAGE_KEYS.LOCAL_BOOKMARKS);
    return (result[STORAGE_KEYS.LOCAL_BOOKMARKS] as Record<string, unknown>) ?? null;
  }

  async setLocalBookmarks(bookmarks: Record<string, unknown>): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.LOCAL_BOOKMARKS]: bookmarks });
  }

  async getSyncBaseline(): Promise<Record<string, unknown> | null> {
    const result = await this.driver.read(STORAGE_KEYS.SYNC_BASELINE);
    return (result[STORAGE_KEYS.SYNC_BASELINE] as Record<string, unknown>) ?? null;
  }

  async setSyncBaseline(baseline: Record<string, unknown>): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.SYNC_BASELINE]: baseline });
  }

  /** 写 null 即视为没有基线：本地书签被整体换掉后旧基线不再成立 */
  async clearSyncBaseline(): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.SYNC_BASELINE]: null });
  }

  async getDeviceId(): Promise<string> {
    const result = await this.driver.read(STORAGE_KEYS.DEVICE_ID);
    if (result[STORAGE_KEYS.DEVICE_ID]) {
      return result[STORAGE_KEYS.DEVICE_ID] as string;
    }

    const newId = `${this.driver.devicePrefix}-${crypto.randomUUID()}`;
    await this.driver.write({ [STORAGE_KEYS.DEVICE_ID]: newId });
    return newId;
  }

  async getLogs(): Promise<LogEntry[]> {
    const result = await this.driver.read(STORAGE_KEYS.LOGS);
    const logs = (result[STORAGE_KEYS.LOGS] as LogEntry[]) || [];
    // 读取路径也按保留策略裁剪：仅在内存裁剪，不回写，避免旧日志长期留在界面上
    return pruneLogs(logs);
  }

  async setLogs(logs: LogEntry[]): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.LOGS]: pruneLogs(logs) });
  }

  async clearLogs(): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.LOGS]: [] });
  }

  async getSuggestions(): Promise<ActionableSuggestion[]> {
    const result = await this.driver.read(STORAGE_KEYS.SUGGESTIONS);
    return normalizeSuggestions(result[STORAGE_KEYS.SUGGESTIONS]);
  }

  async setSuggestions(suggestions: ActionableSuggestion[]): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.SUGGESTIONS]: normalizeSuggestions(suggestions) });
  }

  async clearSuggestions(): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.SUGGESTIONS]: [] });
  }

  async getAutoOrganizeSuggestions(): Promise<AutoOrganizeSuggestion[]> {
    const result = await this.driver.read([STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS, 'autoOrganizeSuggestion']);
    const list = result[STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS];
    if (Array.isArray(list)) {
      return list.map(normalizeAutoOrganizeSuggestion).filter(Boolean) as AutoOrganizeSuggestion[];
    }

    const legacy = normalizeAutoOrganizeSuggestion(result.autoOrganizeSuggestion);
    return legacy ? [legacy] : [];
  }

  async setAutoOrganizeSuggestions(suggestions: AutoOrganizeSuggestion[]): Promise<void> {
    await this.driver.write({
      [STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS]: suggestions.map(normalizeAutoOrganizeSuggestion).filter(Boolean),
      autoOrganizeSuggestion: null,
    });
  }

  async getAutoOrganizeRecentFolder(): Promise<AutoOrganizeRecentFolder | null> {
    const result = await this.driver.read(STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER);
    return normalizeAutoOrganizeRecentFolder(result[STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER]);
  }

  async setAutoOrganizeRecentFolder(folder: AutoOrganizeRecentFolder | null): Promise<void> {
    await this.driver.write({
      [STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER]: folder ? normalizeAutoOrganizeRecentFolder(folder) : null,
    });
  }

  async getTaskResults(): Promise<TaskResultsState> {
    const result = await this.driver.read(STORAGE_KEYS.TASK_RESULTS);
    return normalizeTaskResults((result[STORAGE_KEYS.TASK_RESULTS] as TaskResultsState) || createEmptyTaskResults());
  }

  async setTaskResults(results: TaskResultsState): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.TASK_RESULTS]: normalizeTaskResults(results) });
  }

  async clearTaskResults(): Promise<void> {
    await this.driver.write({ [STORAGE_KEYS.TASK_RESULTS]: createEmptyTaskResults() });
  }

  async clear(): Promise<void> {
    await this.driver.clear();
  }
}
