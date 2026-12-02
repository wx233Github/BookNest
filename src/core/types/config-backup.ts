import type { Bookmark } from './bookmark';
import type { SettingsData } from './settings';
import type { ActionableSuggestion } from './suggestion';

/** 导出备份的范围：只导出设置，或连带书签/日志等数据一起导出 */
export type ConfigBackupScope = 'settings' | 'settings_bookmarks' | 'all';

export type ConfigBackupLogEntry = {
  id: string;
  at: string;
  message: string;
  level: 'info' | 'warning' | 'error';
};

/**
 * 一份导出到本地的配置备份内容（不落扩展存储，只作为文件存在）。
 * 按 scope 不同，bookmarks / logs / suggestions 可能缺省。
 */
export interface ConfigBackupBundle {
  version: 1;
  createdAt: string;
  scope: ConfigBackupScope;
  settings: SettingsData;
  bookmarks?: Bookmark[];
  logs?: ConfigBackupLogEntry[];
  suggestions?: ActionableSuggestion[];
}
