import { ChromeStorageAdapter, ChromeBookmarkAdapter, ChromeNetworkAdapter } from '../src/platforms/chrome/adapters';
import { FirefoxStorageAdapter, FirefoxBookmarkAdapter, FirefoxNetworkAdapter } from '../src/platforms/firefox/adapters';
import { WebDAVClient, ManifestManager } from '../src/core/webdav';
import { SyncEngine, BackupManager, ConflictResolver, generateAutoOrganizeSuggestion } from '../src/core/services';
import { appendLogEntry } from '../src/lib/logs';
import { writeSyncRuntime } from '../src/lib/sync-runtime';
import { isFirefoxWebExtensionEnvironment } from '../src/lib/extension-host';
import { getRuntimePlatformState, isAndroidPlatform } from '../src/lib/runtime-platform';
import { shouldCreateSyncBackup } from '../src/lib/sync-backup-policy';
import type { SyncProgress } from '../src/core/types/sync';

const storageAdapter = isFirefoxWebExtensionEnvironment() ? new FirefoxStorageAdapter() : new ChromeStorageAdapter();
const bookmarkAdapter = isFirefoxWebExtensionEnvironment() ? new FirefoxBookmarkAdapter() : new ChromeBookmarkAdapter();
const networkAdapter = isFirefoxWebExtensionEnvironment() ? new FirefoxNetworkAdapter() : new ChromeNetworkAdapter();
const conflictResolver = new ConflictResolver();

let syncEngine: SyncEngine | null = null;
let backupManager: BackupManager | null = null;
let manifestManager: ManifestManager | null = null;

const SYNC_ALARM_NAME = 'periodic-sync';
const authChallengeCounts = new Map<string, number>();
let isBookmarkImporting = false;
let syncPromise: Promise<void> | null = null;
let autoPushTimer: ReturnType<typeof setTimeout> | null = null;
let autoOrganizeWindowId: number | null = null;
let autoOrganizeFocusArmedAt = 0;

const AUTO_ORGANIZE_READY_MESSAGE = '已生成书签整理建议';
const AUTO_ORGANIZE_FAILED_MESSAGE = '书签整理建议生成失败';

const pushBackgroundLog = async (message: string, level: 'info' | 'warning' | 'error' = 'info') => {
  const existing = await storageAdapter.getLogs();
  await storageAdapter.setLogs(appendLogEntry(existing, {
    id: `log-bg-${Date.now()}`,
    at: new Date().toISOString(),
    level,
    message,
  }));
};

const updateRecentAutoOrganizeFolder = async (payload: { id: string; path: string }) => {
  const normalizedPath = payload.path.trim();
  const segments = normalizedPath.split('/').filter(Boolean);

  await storageAdapter.setAutoOrganizeRecentFolder({
    id: payload.id,
    path: normalizedPath,
    title: segments[segments.length - 1] || normalizedPath,
    usedAt: new Date().toISOString(),
  });
};

const getCurrentPendingAutoOrganizeSuggestion = async () => {
  const suggestions = await storageAdapter.getAutoOrganizeSuggestions();
  return suggestions.find((item) => item.status === 'pending') ?? null;
};

const applyPendingAutoOrganizeSuggestion = async (reason: 'window_closed' | 'window_blurred') => {
  const current = await getCurrentPendingAutoOrganizeSuggestion();
  if (!current || current.status !== 'pending') {
    return false;
  }

  const targetParentId = current.manualParentId || current.suggestedParentId;
  const targetPath = current.manualParentPath || current.suggestedParentPath || '未命名目录';
  const nextTitle = current.manualTitle || current.suggestedTitle;

  if (nextTitle && nextTitle !== current.bookmarkTitle) {
    await bookmarkAdapter.updateBookmark(current.bookmarkId, { title: nextTitle });
  }

  await bookmarkAdapter.moveBookmark(current.bookmarkId, targetParentId);
  await updateRecentAutoOrganizeFolder({
    id: targetParentId,
    path: targetPath,
  });
  const suggestions = await storageAdapter.getAutoOrganizeSuggestions();
  await storageAdapter.setAutoOrganizeSuggestions(suggestions.filter((item) => item.id !== current.id));
  await pushBackgroundLog(
    reason === 'window_closed'
      ? `已自动整理新书签到 ${targetPath}（确认窗口关闭后自动应用）`
      : `已自动整理新书签到 ${targetPath}（确认窗口失焦后自动应用）`
  );

  return true;
};

const isAutoOrganizeCandidate = (bookmark?: chrome.bookmarks.BookmarkTreeNode) =>
  Boolean(bookmark?.url && /^https?:\/\//i.test(bookmark.url));

const openAutoOrganizePage = async () => {
  const url = chrome.runtime.getURL('auto-organize/index.html');
  await chrome.tabs.create({ url });
};

const notifyAutoOrganizeSuggestionReady = async (
  bookmark: chrome.bookmarks.BookmarkTreeNode | undefined,
  tone: 'success' | 'failure' = 'success'
) => {
  if (!bookmark?.url) {
    return;
  }

  try {
    const tabs = await chrome.tabs.query({ url: bookmark.url });
    const targetTab = tabs.find((tab) => typeof tab.id === 'number')
      ?? (await chrome.tabs.query({ active: true, lastFocusedWindow: true })).find((tab) => typeof tab.id === 'number');

    if (!targetTab?.id) {
      return;
    }

    await chrome.tabs.sendMessage(targetTab.id, {
      type: 'auto-organize-suggestion-ready',
      message: tone === 'failure' ? AUTO_ORGANIZE_FAILED_MESSAGE : AUTO_ORGANIZE_READY_MESSAGE,
      tone,
    }).catch(() => undefined);
  } catch {
    // Ignore unsupported tabs; popup entry remains available.
  }
};

const normalizeBaseUrl = (url: string) => (url.endsWith('/') ? url : `${url}/`);

const getMatchingWebdavSettings = async (requestUrl: string) => {
  const settings = await storageAdapter.getSettings();
  if (!settings?.webdav?.enabled || settings.webdav.authType !== 'basic' || !settings.webdav.baseUrl) {
    return null;
  }

  try {
    const configuredBaseUrl = normalizeBaseUrl(settings.webdav.baseUrl);
    const configured = new URL(configuredBaseUrl);
    const requested = new URL(requestUrl);

    const sameOrigin = configured.origin === requested.origin;

    if (!sameOrigin) {
      return null;
    }

    return settings.webdav;
  } catch (error) {
    console.warn('[Background] 解析 WebDAV URL 失败:', error);
    return null;
  }
};

const initializeServices = async () => {
  const settings = await storageAdapter.getSettings();
  if (!settings || !settings.webdav?.enabled || !settings.webdav?.baseUrl) {
    return false;
  }

  try {
    conflictResolver.setStrategy(settings.general?.syncStrategy ?? 'merge');
    const webdavConfig = {
      baseUrl: settings.webdav.baseUrl,
      username: settings.webdav.username,
      password: settings.webdav.password,
      authType: settings.webdav.authType
    };

    const webdavClient = new WebDAVClient(webdavConfig, networkAdapter);
    manifestManager = new ManifestManager(webdavClient, {
      enabled: settings.webdav.encryptionEnabled === true,
      password: settings.webdav.encryptionPassword ?? '',
    });
    syncEngine = new SyncEngine(storageAdapter, bookmarkAdapter, manifestManager, conflictResolver);
    backupManager = new BackupManager(storageAdapter, bookmarkAdapter, manifestManager);

    await syncEngine.initialize();
    await backupManager.initialize();

    return true;
  } catch {
    return false;
  }
};

const scheduleAlarms = async () => {
  const settings = await storageAdapter.getSettings();
  if (!settings) return;

  if (settings.webdav?.enabled && settings.general?.scheduledSyncEnabled && settings.general?.syncIntervalMinutes && settings.general.syncIntervalMinutes > 0) {
    const exists = await chrome.alarms.get(SYNC_ALARM_NAME);
    if (!exists) {
      chrome.alarms.create(SYNC_ALARM_NAME, {
        delayInMinutes: settings.general.syncIntervalMinutes,
        periodInMinutes: settings.general.syncIntervalMinutes
      });
    }
  } else {
    await chrome.alarms.clear(SYNC_ALARM_NAME);
  }
};

// 同步运行状态写入 storage，选项页据此显示「同步中」进度（后台 service worker 与页面不共享内存）
const runSync = async (forcedAction?: 'push' | 'pull' | 'merge') => {
  if (syncPromise) {
    return syncPromise;
  }

  syncPromise = runSyncLocked(forcedAction);
  try {
    await syncPromise;
  } finally {
    syncPromise = null;
  }
};

const runSyncLocked = async (forcedAction?: 'push' | 'pull' | 'merge') => {
  const initialized = await initializeServices();
  if (!initialized) {
    return;
  }

  try {
    const settings = await storageAdapter.getSettings();
    if (!settings) {
      return;
    }

    conflictResolver.setStrategy(settings.general?.syncStrategy ?? 'merge');

    const compare = await syncEngine!.compare();

    // 没有任何差异时直接返回：不跑同步、也不写日志，避免自动同步把日志刷屏
    if (compare.differences.length === 0) {
      chrome.action.setBadgeText({ text: '' });
      writeSyncRuntime({ syncing: false });
      return;
    }

    // 只提示不同步：自动触发只检查差异并提示，绝不落盘
    if (settings.general?.notifyOnlyMode && !forcedAction) {
      const pending = compare.differences.length;
      if (pending > 0) {
        await pushBackgroundLog(`检测到 ${pending} 项待同步（只提示模式，未自动同步）`, 'info');
        chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
        chrome.action.setBadgeText({ text: String(pending) });
      }
      return;
    }
    if (settings.general?.backupOnSync && shouldCreateSyncBackup(compare)) {
      const backup = await backupManager!.createBackup('同步前自动备份');
      if (!backup.success) {
        throw new Error(backup.error || '同步前备份失败，已取消同步');
      }
    }

    const action = forcedAction ?? (settings.general?.syncStrategy === 'push_local'
      ? 'push'
      : settings.general?.syncStrategy === 'pull_remote'
        ? 'pull'
        : 'merge');

    const startedAt = Date.now();
    const onProgress = (p: SyncProgress) =>
      writeSyncRuntime({ syncing: true, action, phase: p.phase, processed: p.processed, total: p.total, startedAt });
    writeSyncRuntime({ syncing: true, action, phase: 'preparing', processed: 0, total: 0, startedAt });

    // 安全保护按设置开关：一次删除/新增超过 20% 就暂停，等用户手动确认
    const enforceSafety = settings.general?.syncSafetyEnabled !== false;
    const result = action === 'push'
      ? (writeSyncRuntime({ syncing: true, action, phase: 'processing', processed: 0, total: 0, startedAt }), await syncEngine!.push())
      : action === 'pull'
        ? await syncEngine!.pull(onProgress, { enforceSafety })
        : await syncEngine!.merge(onProgress, { enforceSafety });
    const durationMs = Date.now() - startedAt;
    writeSyncRuntime({ syncing: false, action, durationMs, lastDurationMs: durationMs, finishedAt: new Date().toISOString() });
    // 自动同步是后台行为，必须留痕：成功也写一条 info，否则用户看不到它跑过。
    const count = action === 'pull' ? result.pulled : result.pushed;
    const label = action === 'push'
      ? '已上传本地变更到云端'
      : action === 'pull'
        ? '已从云端下载最新书签'
        : '已合并云端更改';
    await pushBackgroundLog(`自动同步完成：${label}（共 ${count} 项）`);
  } catch (error) {
    writeSyncRuntime({ syncing: false });
    if (error instanceof Error && error.name === 'SyncSafetyError') {
      console.warn('[Sync] 自动同步已暂停（安全保护）:', error.message);
      await pushBackgroundLog(`自动同步已暂停：${error.message}`, 'warning');
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
      chrome.action.setBadgeText({ text: '!' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 8000);
      return;
    }
    console.error('[Sync] 自动同步失败:', error);
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    chrome.action.setBadgeText({ text: '!' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 5000);
  }
};

// 变更触发的同步：延迟可配置（默认 10 秒），与定时同步相互独立；
// 触发后按当前同步策略执行（不再固定只推送）。
const scheduleAutoPush = async () => {
  if (autoPushTimer) {
    clearTimeout(autoPushTimer);
  }

  const settings = await storageAdapter.getSettings();
  const rawDelay = Number(settings?.general?.autoSyncDelaySeconds ?? 10);
  const delayMs = Math.min(Math.max(Number.isFinite(rawDelay) ? rawDelay : 10, 1), 300) * 1000;

  autoPushTimer = setTimeout(() => {
    autoPushTimer = null;
    void runSync();
  }, delayMs);
};

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SYNC_ALARM_NAME) {
    await runSync();
  }
});

chrome.bookmarks.onCreated.addListener(async (id, bookmark) => {
  const settings = await storageAdapter.getSettings();
  if (settings?.general?.autoPushOnChange) {
    scheduleAutoPush();
  }

  if (isBookmarkImporting || !settings?.ai?.enabled || !settings.ai.autoOrganizeNewBookmarks || !isAutoOrganizeCandidate(bookmark)) {
    return;
  }

  try {
    const suggestion = await generateAutoOrganizeSuggestion({
      bookmarkId: id,
      settings,
      storageAdapter,
      bookmarkAdapter,
      createdBookmark: bookmark,
    });
    if (!suggestion) {
      return;
    }

    if (suggestion.mode === 'fallback') {
      await pushBackgroundLog(
        `自动整理改为手动选目录：${suggestion.reasons[0] || '未返回具体失败原因'}`,
        'warning'
      );
    }

    const runtimePlatform = await getRuntimePlatformState();

    if (runtimePlatform.isAndroid || await isAndroidPlatform()) {
      const isFailureSuggestion = suggestion.mode === 'fallback';
      await notifyAutoOrganizeSuggestionReady(bookmark, isFailureSuggestion ? 'failure' : 'success');
      return;
    }

    chrome.windows.create({
      url: chrome.runtime.getURL('auto-organize/index.html'),
      type: 'popup',
      width: 420,
      height: 520,
      focused: true,
    }, (window) => {
      if (chrome.runtime.lastError) {
        console.error('[Auto-organize] 打开确认窗口失败:', chrome.runtime.lastError.message);
        void pushBackgroundLog(`自动整理确认窗口打开失败：${chrome.runtime.lastError.message}`, 'warning');
        return;
      }

      autoOrganizeWindowId = window?.id ?? null;
      autoOrganizeFocusArmedAt = Date.now() + 2000;
      if (window?.id) {
        chrome.windows.update(window.id, { focused: true, drawAttention: true }).catch(() => undefined);
      }
    });
  } catch (error) {
    console.error('[Auto-organize] 新书签自动整理失败:', error);
    await pushBackgroundLog(`自动整理新书签失败：${error instanceof Error ? error.message : '未知错误'}`, 'error');
  }
});

chrome.bookmarks.onImportBegan.addListener(async () => {
  isBookmarkImporting = true;
  console.info('[Auto-organize] 检测到书签导入，已临时暂停自动整理');
});

chrome.bookmarks.onImportEnded.addListener(async () => {
  isBookmarkImporting = false;
  console.info('[Auto-organize] 书签导入完成，自动整理已恢复');
});

chrome.bookmarks.onChanged.addListener(async () => {
  const settings = await storageAdapter.getSettings();
  if (settings?.general?.autoPushOnChange) {
    scheduleAutoPush();
  }
});

chrome.bookmarks.onRemoved.addListener(async () => {
  const settings = await storageAdapter.getSettings();
  if (settings?.general?.autoPushOnChange) {
    scheduleAutoPush();
  }
});

chrome.bookmarks.onMoved.addListener(async () => {
  const settings = await storageAdapter.getSettings();
  if (settings?.general?.autoPushOnChange) {
    scheduleAutoPush();
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  await initializeServices();
  await scheduleAlarms();
});

chrome.runtime.onStartup.addListener(async () => {
  await initializeServices();
  await scheduleAlarms();
  const settings = await storageAdapter.getSettings();
  if (settings?.webdav?.enabled && settings.webdav.autoPull) {
    await runSync();
  }
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes.settings) {
    await scheduleAlarms();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'auto-organize-dismiss') {
    void (async () => {
      const current = await getCurrentPendingAutoOrganizeSuggestion();
      if (current?.status === 'pending') {
        const suggestions = await storageAdapter.getAutoOrganizeSuggestions();
        await storageAdapter.setAutoOrganizeSuggestions(suggestions.filter((item) => item.id !== current.id));
      }
      sendResponse({ ok: true });
    })();

    return true;
  }

  if (message?.type === 'open-auto-organize-page') {
    void (async () => {
      try {
        await openAutoOrganizePage();
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '打开审批页失败' });
      }
    })();

    return true;
  }

  if (message?.type !== 'open-external-url' || typeof message.url !== 'string') {
    return undefined;
  }

  chrome.tabs.create({ url: message.url }, () => {
    if (chrome.runtime.lastError) {
      sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      return;
    }

    sendResponse({ ok: true });
  });

  return true;
});

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId !== autoOrganizeWindowId) {
    return;
  }

  autoOrganizeWindowId = null;
  autoOrganizeFocusArmedAt = 0;
  void (async () => {
    await applyPendingAutoOrganizeSuggestion('window_closed');
  })().catch((error) => {
    console.error('[Auto-organize] 关闭窗口后自动确认失败:', error);
    void pushBackgroundLog(`关闭确认窗口后自动整理失败：${error instanceof Error ? error.message : '未知错误'}`, 'error');
  });
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (!autoOrganizeWindowId || windowId === autoOrganizeWindowId || Date.now() < autoOrganizeFocusArmedAt) {
    return;
  }

  const confirmedWindowId = autoOrganizeWindowId;
  autoOrganizeWindowId = null;
  autoOrganizeFocusArmedAt = 0;

  void (async () => {
    const applied = await applyPendingAutoOrganizeSuggestion('window_blurred');
    if (!applied) {
      return;
    }
    await chrome.windows.remove(confirmedWindowId).catch(() => undefined);
  })().catch((error) => {
    console.error('[Auto-organize] 失焦自动确认失败:', error);
    void pushBackgroundLog(`确认窗口失焦后自动整理失败：${error instanceof Error ? error.message : '未知错误'}`, 'error');
  });
});

chrome.webRequest.onAuthRequired.addListener(
  (details, callback) => {
    void (async () => {
      if (details.isProxy) {
        if (!callback) {
          return;
        }
        callback({ cancel: false });
        return;
      }

      const webdavSettings = await getMatchingWebdavSettings(details.url);
      if (!webdavSettings?.username || !webdavSettings.password) {
        if (!callback) {
          return;
        }
        callback({ cancel: false });
        return;
      }

      console.info('[Background] 捕获 WebDAV Basic Auth challenge:', details.url);

      const attempts = authChallengeCounts.get(details.requestId) ?? 0;
      authChallengeCounts.set(details.requestId, attempts + 1);

      if (attempts >= 1) {
        console.warn('[Background] 已取消重复的 WebDAV Basic Auth challenge:', details.url);
        if (!callback) {
          return;
        }
        callback({ cancel: true });
        return;
      }

      if (!callback) {
        return;
      }
      callback({
        authCredentials: {
          username: webdavSettings.username,
          password: webdavSettings.password,
        },
      });
    })().catch((error) => {
      console.error('[Background] 处理 WebDAV Auth challenge 失败:', error);
      if (callback) {
        callback({ cancel: true });
      }
    });

    return undefined;
  },
  { urls: ['<all_urls>'] },
  ['asyncBlocking']
);

chrome.webRequest.onCompleted.addListener((details) => {
  authChallengeCounts.delete(details.requestId);
}, { urls: ['<all_urls>'] });

chrome.webRequest.onErrorOccurred.addListener((details) => {
  authChallengeCounts.delete(details.requestId);
}, { urls: ['<all_urls>'] });

export {};
