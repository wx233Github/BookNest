import {
  buildConfigBackupFile,
  createConfigBackupBundle,
  getConfigBackupScopeLabel,
  normalizeConfigBackupBundle,
  parseConfigBackupFile,
  summarizeConfigBackupBundle,
} from '@/lib/config-backup';
import type { ConfigBackupBundle } from '@/core/types/config-backup';
import { decryptConfigBackupBundle, encryptConfigBackupBundle } from '@/core/adapters/config-backup-cipher';
import { applySnapshotToLocal } from '@/core/services/bookmark-snapshot-apply';
import { buildLocalBookmarkSnapshot } from '@/core/services/bookmark-sync-utils';
import { pruneLogs } from '@/lib/logs';
import type { BookmarkAdapter } from '@/core/adapters/bookmark';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { ConfigBackupScope } from '@/core/types/config-backup';
import type { SettingsData } from '@/core/types/settings';

type LogLevel = 'info' | 'warning' | 'error';

export type ConfigBackupImportSummary = {
  scope: ConfigBackupScope;
  bookmarkCount: number;
  logCount: number;
  suggestionCount: number;
};

/** 导入前的预览：页面拿它在确认弹窗里说明「这个文件装了什么」，不必自己解密 */

/**
 * 本地配置备份：导出成一个加密文件、从文件导入并应用。
 * 不在扩展存储里缓存备份列表，文件本身就是唯一的备份载体。
 */
export const createConfigBackupEntryActions = (deps: {
  storageAdapter: StorageAdapter;
  bookmarkAdapter: BookmarkAdapter;
  pushLog: (message: string, level?: LogLevel) => Promise<void>;
}) => {
  const readBundle = async (text: string): Promise<ConfigBackupBundle> => {
    const payload = parseConfigBackupFile(text);
    if (!payload) {
      throw new Error('文件格式不正确，请选择本扩展导出的备份文件');
    }
    const bundle = normalizeConfigBackupBundle(await decryptConfigBackupBundle(payload));
    if (!bundle) {
      throw new Error('无法读取该备份文件，内容可能已损坏');
    }
    return bundle;
  };

  return {
    /** 只读预览：解析 + 解密 + 校验，不写任何存储。页面靠它显示导入范围与数量 */
    inspectConfigBackupFile: async (text: string): Promise<ConfigBackupImportSummary & { scopeLabel: string }> => {
      const bundle = await readBundle(text);
      const summary = summarizeConfigBackupBundle(bundle);
      return {
        scope: bundle.scope,
        scopeLabel: summary.scopeLabel,
        bookmarkCount: summary.bookmarkCount,
        logCount: summary.logCount,
        suggestionCount: summary.suggestionCount,
      };
    },

    /** 导出：按范围收集当前数据，加密后返回可直接保存为 .json 的文件内容 */
    exportConfigBackup: async (scope: ConfigBackupScope, fallbackSettings?: SettingsData): Promise<string> => {
      // 首次安装时本地还没落过设置，这时用调用方传入的当前设置兜底
      const settings = (await deps.storageAdapter.getSettings()) ?? fallbackSettings;
      if (!settings) {
        throw new Error('尚未加载到设置，无法导出配置备份');
      }

      const bundle = createConfigBackupBundle({
        scope,
        settings,
        bookmarks:
          scope === 'settings'
            ? undefined
            : buildLocalBookmarkSnapshot(
                await deps.bookmarkAdapter.getTree(),
                await deps.storageAdapter.getLocalBookmarks(),
                'chrome',
              ).bookmarks,
        logs: scope === 'all' ? await deps.storageAdapter.getLogs() : undefined,
        suggestions: scope === 'all' ? await deps.storageAdapter.getSuggestions() : undefined,
      });

      const payload = await encryptConfigBackupBundle(bundle);
      await deps.pushLog(`已导出配置备份（${getConfigBackupScopeLabel(scope)}）`, 'info');
      return buildConfigBackupFile(payload);
    },

    /**
     * 导入：解密文件内容并直接应用（覆盖当前设置，按范围还原书签/日志/建议）。
     * 先把旧状态留在内存，任一步失败就回滚已写入的部分，避免留下「半套」状态。
     */
    importConfigBackupFile: async (text: string): Promise<ConfigBackupImportSummary> => {
      const bundle = await readBundle(text);

      const previousSettings = await deps.storageAdapter.getSettings();
      const previousLogs = await deps.storageAdapter.getLogs();
      const previousSuggestions = await deps.storageAdapter.getSuggestions();
      const previousBindings = await deps.storageAdapter.getLocalBookmarks();

      try {
        await deps.storageAdapter.setSettings(bundle.settings);

        if (bundle.bookmarks) {
          await applySnapshotToLocal({
            bookmarkAdapter: deps.bookmarkAdapter,
            storage: deps.storageAdapter,
            bookmarks: bundle.bookmarks,
            mode: 'mirror',
          });
          // 书签被整体替换：旧基线描述的是替换前那棵树，留着会被下次合并读成「整批删除」
          await deps.storageAdapter.clearSyncBaseline?.();
        }
        // 日志按合并处理：文件里的日志并入本地，按 id 去重、按时间保留最近记录，避免清掉本地新日志
        if (bundle.logs) {
          await deps.storageAdapter.setLogs(pruneLogs([...bundle.logs, ...previousLogs]));
        }
        if (bundle.suggestions) {
          await deps.storageAdapter.setSuggestions(bundle.suggestions);
        }
      } catch (error) {
        // 回滚已写入的部分，尽力恢复导入前的状态
        await deps.storageAdapter.setSettings(previousSettings ?? bundle.settings).catch(() => {});
        await deps.storageAdapter.setLogs(previousLogs).catch(() => {});
        await deps.storageAdapter.setSuggestions(previousSuggestions).catch(() => {});
        if (previousBindings) {
          await deps.storageAdapter.setLocalBookmarks(previousBindings).catch(() => {});
        }
        throw error;
      }

      const summary = summarizeConfigBackupBundle(bundle);
      await deps.pushLog(`已从文件导入配置备份（${summary.scopeLabel}）`, 'info');
      return {
        scope: bundle.scope,
        bookmarkCount: summary.bookmarkCount,
        logCount: summary.logCount,
        suggestionCount: summary.suggestionCount,
      };
    },
  };
};
