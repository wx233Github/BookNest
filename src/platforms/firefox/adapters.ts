import type { StorageAdapter } from '../../core/adapters/storage';
import type { BookmarkAdapter, BookmarkNode } from '../../core/adapters/bookmark';
import type { SettingsData, BackupConfig } from '../../core/types/settings';
import type { AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '../../core/types/auto-organize';
import type { ActionableSuggestion } from '../../core/types/suggestion';
import type { TaskResultsState } from '../../core/types/task-results';
import { STORAGE_KEYS } from '../shared/storage-keys';
import {
  normalizeAutoOrganizeRecentFolder,
  normalizeAutoOrganizeSuggestion,
  normalizeSuggestions,
  normalizeTaskResults,
  createEmptyTaskResults,
} from '../shared/normalize';
import { pruneLogs } from '../../lib/logs';

export class FirefoxStorageAdapter implements StorageAdapter {
  async getSettings(): Promise<SettingsData | null> {
    const result = await browser.storage.local.get(STORAGE_KEYS.SETTINGS);
    return result[STORAGE_KEYS.SETTINGS] as SettingsData | null;
  }
  
  async setSettings(settings: SettingsData): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
  }
  
  async getBackupConfig(): Promise<BackupConfig> {
    const result = await browser.storage.local.get(STORAGE_KEYS.BACKUP_CONFIG);
    return (result[STORAGE_KEYS.BACKUP_CONFIG] as BackupConfig) || {
      retention: 10,
      fullSyncInterval: 7,
      backupOnSync: true,
    };
  }
  
  async setBackupConfig(config: BackupConfig): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.BACKUP_CONFIG]: config });
  }
  
  async getLastSyncTime(): Promise<string | null> {
    const result = await browser.storage.local.get(STORAGE_KEYS.LAST_SYNC);
    return result[STORAGE_KEYS.LAST_SYNC] as string | null;
  }
  
  async setLastSyncTime(time: string): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.LAST_SYNC]: time });
  }
  
  async getLastBackupTime(): Promise<string | null> {
    const result = await browser.storage.local.get(STORAGE_KEYS.LAST_BACKUP);
    return result[STORAGE_KEYS.LAST_BACKUP] as string | null;
  }
  
  async setLastBackupTime(time: string): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.LAST_BACKUP]: time });
  }
  
  async getLocalBookmarks(): Promise<Record<string, unknown> | null> {
    const result = await browser.storage.local.get(STORAGE_KEYS.LOCAL_BOOKMARKS);
    return result[STORAGE_KEYS.LOCAL_BOOKMARKS] as Record<string, unknown> | null;
  }
  
  async setLocalBookmarks(bookmarks: Record<string, unknown>): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.LOCAL_BOOKMARKS]: bookmarks });
  }
  
  async getDeviceId(): Promise<string> {
    const result = await browser.storage.local.get(STORAGE_KEYS.DEVICE_ID);
    if (result[STORAGE_KEYS.DEVICE_ID]) {
      return result[STORAGE_KEYS.DEVICE_ID] as string;
    }
    
    const newId = `firefox-${crypto.randomUUID()}`;
    await browser.storage.local.set({ [STORAGE_KEYS.DEVICE_ID]: newId });
    return newId;
  }

  async getLogs(): Promise<Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }>> {
    const result = await browser.storage.local.get(STORAGE_KEYS.LOGS);
    return (result[STORAGE_KEYS.LOGS] as Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }>) || [];
  }

  async setLogs(logs: Array<{ id: string; at: string; message: string; level: 'info' | 'warning' | 'error' }>): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.LOGS]: pruneLogs(logs) });
  }

  async clearLogs(): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.LOGS]: [] });
  }

  async getSuggestions(): Promise<ActionableSuggestion[]> {
    const result = await browser.storage.local.get(STORAGE_KEYS.SUGGESTIONS);
    return normalizeSuggestions(result[STORAGE_KEYS.SUGGESTIONS]);
  }

  async setSuggestions(suggestions: ActionableSuggestion[]): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.SUGGESTIONS]: normalizeSuggestions(suggestions) });
  }

  async clearSuggestions(): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.SUGGESTIONS]: [] });
  }

  async getAutoOrganizeSuggestions(): Promise<AutoOrganizeSuggestion[]> {
    const result = await browser.storage.local.get([STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS, 'autoOrganizeSuggestion']);
    const list = result[STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS];
    if (Array.isArray(list)) {
      return list.map(normalizeAutoOrganizeSuggestion).filter(Boolean) as AutoOrganizeSuggestion[];
    }

    const legacy = normalizeAutoOrganizeSuggestion((result as Record<string, unknown>).autoOrganizeSuggestion);
    return legacy ? [legacy] : [];
  }

  async setAutoOrganizeSuggestions(suggestions: AutoOrganizeSuggestion[]): Promise<void> {
    await browser.storage.local.set({
      [STORAGE_KEYS.AUTO_ORGANIZE_SUGGESTIONS]: suggestions.map(normalizeAutoOrganizeSuggestion).filter(Boolean),
      autoOrganizeSuggestion: null,
    });
  }

  async getAutoOrganizeRecentFolder(): Promise<AutoOrganizeRecentFolder | null> {
    const result = await browser.storage.local.get(STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER);
    return normalizeAutoOrganizeRecentFolder(result[STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER]);
  }

  async setAutoOrganizeRecentFolder(folder: AutoOrganizeRecentFolder | null): Promise<void> {
    await browser.storage.local.set({
      [STORAGE_KEYS.AUTO_ORGANIZE_RECENT_FOLDER]: folder ? normalizeAutoOrganizeRecentFolder(folder) : null,
    });
  }

  async getTaskResults(): Promise<TaskResultsState> {
    const result = await browser.storage.local.get(STORAGE_KEYS.TASK_RESULTS);
    return normalizeTaskResults((result[STORAGE_KEYS.TASK_RESULTS] as TaskResultsState) || createEmptyTaskResults());
  }

  async setTaskResults(results: TaskResultsState): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.TASK_RESULTS]: normalizeTaskResults(results) });
  }

  async clearTaskResults(): Promise<void> {
    await browser.storage.local.set({ [STORAGE_KEYS.TASK_RESULTS]: createEmptyTaskResults() });
  }

  async getBackupContent(backupId: string): Promise<string | null> {
    const key = `bkup_${backupId}`;
    const result = await browser.storage.local.get(key);
    const value = result[key];
    return typeof value === 'string' ? value : null;
  }

  async setBackupContent(backupId: string, content: string): Promise<void> {
    const key = `bkup_${backupId}`;
    await browser.storage.local.set({ [key]: content });
  }

  async removeBackupContent(backupId: string): Promise<void> {
    const key = `bkup_${backupId}`;
    await browser.storage.local.remove(key);
  }
  
  async clear(): Promise<void> {
    await browser.storage.local.clear();
  }
}

export class FirefoxBookmarkAdapter implements BookmarkAdapter {
  async getTree(): Promise<BookmarkNode[]> {
    const tree = await browser.bookmarks.getTree();
    return tree || [];
  }
  
  async getBookmarks(parentId: string): Promise<BookmarkNode[]> {
    const children = await browser.bookmarks.getChildren(parentId);
    return children || [];
  }
  
  async createBookmark(bookmark: { title: string; url?: string; parentId?: string }): Promise<BookmarkNode> {
    const result = await browser.bookmarks.create(bookmark);
    return result;
  }
  
  async updateBookmark(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode> {
    const result = await browser.bookmarks.update(id, changes);
    return result;
  }
  
  async deleteBookmark(id: string): Promise<void> {
    await browser.bookmarks.remove(id);
  }
  
  async moveBookmark(id: string, newParentId: string): Promise<BookmarkNode> {
    const result = await browser.bookmarks.move(id, { parentId: newParentId });
    return result;
  }
  
  async searchBookmarks(query: string): Promise<BookmarkNode[]> {
    const results = await browser.bookmarks.search(query);
    return results || [];
  }
}

export class FirefoxNetworkAdapter {
  async fetch(url: string, options?: RequestInit): Promise<Response> {
    return fetch(url, options);
  }
  
  async get(url: string, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, { headers });
  }
  
  async post(url: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
  }
  
  async put(url: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
  }
  
  async delete(url: string, headers?: Record<string, string>): Promise<Response> {
    return fetch(url, { method: 'DELETE', headers });
  }
  
  async head(url: string, headers?: Record<string, string>): Promise<Record<string, string>> {
    const response = await fetch(url, { method: 'HEAD', headers });
    const result: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
}
