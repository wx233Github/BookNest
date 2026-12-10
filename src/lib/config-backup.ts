import type {
  ConfigBackupBundle,
  ConfigBackupLogEntry,
  ConfigBackupScope,
} from '@/core/types/config-backup';
import type { Bookmark } from '@/core/types/bookmark';
import type { SettingsData } from '@/core/types/settings';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import { defaultSettings } from '@/lib/dashboard-defaults';

export const CONFIG_BACKUP_SCOPES: {
  id: ConfigBackupScope;
  label: string;
  description: string;
}[] = [
  { id: 'settings', label: '仅设置与配置', description: '常规、云端同步、AI 三块设置，不含书签与日志。' },
  {
    id: 'settings_bookmarks',
    label: '设置 + 本地书签',
    description: '在设置之外一并保存当前本地书签快照，可在其它设备还原书签树。',
  },
  {
    id: 'all',
    label: '全部数据',
    description: '设置、书签、日志与整理建议全部打包，体积最大，还原最彻底。',
  },
];

const scopeIds = new Set<ConfigBackupScope>(CONFIG_BACKUP_SCOPES.map((item) => item.id));

export const isConfigBackupScope = (value: unknown): value is ConfigBackupScope =>
  typeof value === 'string' && scopeIds.has(value as ConfigBackupScope);

export const getConfigBackupScopeLabel = (scope: ConfigBackupScope): string =>
  CONFIG_BACKUP_SCOPES.find((item) => item.id === scope)?.label ?? scope;

/** 生成一份导出内容；只按 scope 收集本次需要打包的数据 */
export const createConfigBackupBundle = (input: {
  scope: ConfigBackupScope;
  settings: SettingsData;
  bookmarks?: Bookmark[];
  logs?: ConfigBackupLogEntry[];
  suggestions?: ActionableSuggestion[];
  now?: Date;
}): ConfigBackupBundle => {
  const now = input.now ?? new Date();
  const bundle: ConfigBackupBundle = {
    version: 1,
    createdAt: now.toISOString(),
    scope: input.scope,
    settings: input.settings,
  };

  if (input.scope !== 'settings') {
    bundle.bookmarks = input.bookmarks ?? [];
  }
  if (input.scope === 'all') {
    bundle.logs = input.logs ?? [];
    bundle.suggestions = input.suggestions ?? [];
  }
  return bundle;
};

/** 概要信息，用于导入前的确认提示 */
export const summarizeConfigBackupBundle = (
  bundle: ConfigBackupBundle
): { scopeLabel: string; bookmarkCount: number; logCount: number; suggestionCount: number } => ({
  scopeLabel: getConfigBackupScopeLabel(bundle.scope),
  bookmarkCount: bundle.bookmarks?.length ?? 0,
  logCount: bundle.logs?.length ?? 0,
  suggestionCount: bundle.suggestions?.length ?? 0,
});

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const LOG_LEVELS = new Set(['info', 'warning', 'error']);

/**
 * 把文件里的 settings 与默认设置深合并，逐节兜底，避免旧版本/被改动的文件写入缺字段的设置。
 * 关键字段类型不对时返回 null（拒绝导入）。
 */
export const normalizeConfigBackupSettings = (raw: unknown): SettingsData | null => {
  const candidate = asRecord(raw);
  if (!candidate) return null;

  const general = asRecord(candidate.general);
  const webdav = asRecord(candidate.webdav);
  const ai = asRecord(candidate.ai);
  if (!general || !webdav || !ai) return null;

  const merged: SettingsData = {
    general: { ...defaultSettings.general, ...general },
    webdav: { ...defaultSettings.webdav, ...webdav },
    ai: { ...defaultSettings.ai, ...ai },
  };

  // 关键字段再做类型校验，防止把任意 JSON 当设置写进去
  if (typeof merged.webdav.enabled !== 'boolean') return null;
  if (typeof merged.webdav.baseUrl !== 'string') return null;
  if (typeof merged.ai.baseUrl !== 'string' || typeof merged.ai.model !== 'string') return null;

  return merged;
};

/** 只保留结构合法的日志条目，丢弃外部文件里level 非法或缺少正文的记录 */
const normalizeLogEntries = (raw: unknown): ConfigBackupLogEntry[] => {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ConfigBackupLogEntry => {
    const record = asRecord(item);
    if (!record) return false;
    return (
      typeof record.id === 'string' &&
      typeof record.at === 'string' &&
      typeof record.message === 'string' &&
      LOG_LEVELS.has(record.level as string)
    );
  });
};

/** 校验导入内容结构，丢弃明显被篡改或版本不符的包 */
export const normalizeConfigBackupBundle = (raw: unknown): ConfigBackupBundle | null => {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ConfigBackupBundle>;
  if (candidate.version !== 1) return null;
  if (!isConfigBackupScope(candidate.scope)) return null;
  if (typeof candidate.createdAt !== 'string') return null;

  const settings = normalizeConfigBackupSettings(candidate.settings);
  if (!settings) return null;

  return {
    version: 1,
    createdAt: candidate.createdAt,
    scope: candidate.scope,
    settings,
    ...(Array.isArray(candidate.bookmarks) ? { bookmarks: candidate.bookmarks } : {}),
    ...(Array.isArray(candidate.logs) ? { logs: normalizeLogEntries(candidate.logs) } : {}),
    ...(Array.isArray(candidate.suggestions) ? { suggestions: candidate.suggestions } : {}),
  };
};

/** 导出文件格式标识与版本，导入时校验，避免把别的 JSON 当备份读进来 */
// 格式标识不带产品名，换名/换品牌不用改
export const CONFIG_BACKUP_FILE_FORMAT = 'config-backup';
export const CONFIG_BACKUP_FILE_VERSION = 1;

export interface ConfigBackupFile {
  format: typeof CONFIG_BACKUP_FILE_FORMAT;
  version: number;
  payload: string;
}

/** 把加密后的载荷包成可直接存成 .json 的文件内容 */
export const buildConfigBackupFile = (payload: string): string =>
  JSON.stringify({
    format: CONFIG_BACKUP_FILE_FORMAT,
    version: CONFIG_BACKUP_FILE_VERSION,
    payload,
  } satisfies ConfigBackupFile);

/** 解析导入文件，取出加密载荷；格式不符返回 null */
export const parseConfigBackupFile = (text: string): string | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const file = parsed as Partial<ConfigBackupFile>;
  if (file.format !== CONFIG_BACKUP_FILE_FORMAT) return null;
  if (typeof file.payload !== 'string' || file.payload.length === 0) return null;
  return file.payload;
};
