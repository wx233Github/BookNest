import { useCallback, useEffect, useMemo, useState } from 'react';
import { Settings, Search, X, Loader2 } from 'lucide-react';
import { optionsConfirmText, optionsToastText } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';
import { getPopupQuickActions, getPopupSyncPresentation } from '@/lib/view-models';
import type { PopupSyncPresentation } from '@/lib/view-models';
import { Button } from '@/components/ui/button';
import { ConfirmPopover } from '@/components/ui/confirm-popover';
import { useConfirmRequest } from '@/lib/use-confirm-request';
import { useOptionalToast } from '@/components/ui/toast';
import { BrandMark } from '@/components/brand-mark';
import { PopupQueueBody, PopupRingBody } from '@/components/popup-layouts';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import type { SearchResult } from '@/core/services/bookmark-search';
import { extensionApi } from '@/lib/extension';
import { useSyncCheckFeedback } from '@/lib/use-sync-check-feedback';

function getSyncProgressLabel(phase: string): string {
  switch (phase) {
    case 'preparing':
      return '准备中...';
    case 'processing':
      return '同步中...';
    case 'finalizing':
      return '完成中...';
    default:
      return '同步中...';
  }
}

export function PopupPage({
  data,
  isBootstrapping = false,
  loading,
  onOpenSettings,
  onOpenCloudSettings,
  onOpenLogs,
  onOpenReview,
  onOpenInbox,
  onSyncPush,
  onSyncPull,
  onSyncMerge,
  onRefresh,
  onCreateBackup,
  showInbox,
  inboxBadge,
  inboxDisabled = false,
}: {
  data: DashboardData;
  isBootstrapping?: boolean;
  loading: string | null;
  onOpenSettings: () => void;
  onOpenCloudSettings: () => void;
  /** 打开系统日志：失败提示里的「查看日志」入口，popup 自身没有日志页 */
  onOpenLogs: () => void;
  onOpenReview: () => void;
  onOpenInbox: () => void;
  onSyncPush: () => void | Promise<void>;
  onSyncPull: () => void | Promise<void>;
  onSyncMerge: () => void | Promise<void>;
  onRefresh: () => void | Promise<void>;
  onCreateBackup: () => void | Promise<void>;
  showInbox: boolean;
  inboxBadge?: string | null;
  inboxDisabled?: boolean;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  // 上传会不可逆覆盖云端、下载会按云端结构重建本地，点击后用锚定小弹窗二次确认
  const pushConfirm = useConfirmRequest();
  const pullConfirm = useConfirmRequest();
  const toastApi = useOptionalToast();
  const notify = toastApi?.notify;

  // 快捷动作结束即弹顶部 toast：失败附日志提示与重试；同步成功由状态区自己表达，不弹窗
  const runWithToast = useCallback(
    async (run: () => void | Promise<void>, messages: { success?: string; failure: string }) => {
      try {
        await run();
        if (messages.success) notify?.({ ok: true, title: messages.success });
      } catch (error) {
        const detail = error instanceof Error ? error.message.trim() : '';
        notify?.({
          ok: false,
          title: messages.failure,
          description: detail ? `${detail} · ${optionsToastText.seeLogsHint}` : optionsToastText.seeLogsHint,
          retry: () => {
            void runWithToast(run, messages);
          },
          openLogs: onOpenLogs,
        });
      }
    },
    [notify, onOpenLogs]
  );

  // 「检查同步」四态反馈：转圈至少走完一转再出结果，避免请求快时闪一下就跳成功。
  // 与 options 的同步中心共用同一个 hook，两处行为不会再各自漂移。
  const { state: refreshState, runCheck: runRefreshCheck } = useSyncCheckFeedback(onRefresh);
  const handleRefreshCheck = useCallback(async () => {
    const outcome = await runRefreshCheck();
    // busy：这次调用没拿到结论（上一次还没结束或已被取代），既不报成功也不报失败
    if (outcome === 'busy') return;
    if (outcome === 'ok') {
      notify?.({ ok: true, title: optionsToastText.syncRefreshSuccess });
    } else {
      notify?.({
        ok: false,
        title: optionsToastText.syncRefreshFailed,
        description: optionsToastText.seeLogsHint,
        retry: () => {
          void handleRefreshCheck();
        },
        openLogs: onOpenLogs,
      });
    }
  }, [notify, onOpenLogs, runRefreshCheck]);

  const presentation = useMemo(() => getPopupSyncPresentation(data), [data]);
  const popupLayout = data.settings.general.popupLayout === 'queue' ? 'queue' : 'ring';

  const quickActions = useMemo(
    () =>
      getPopupQuickActions(
        {
          onSyncPush: (anchor?: HTMLElement) => {
            if (anchor) pushConfirm.open(anchor);
            else void runWithToast(onSyncPush, { failure: optionsToastText.syncPushFailed });
          },
          onSyncPull: (anchor?: HTMLElement) => {
            if (anchor) pullConfirm.open(anchor);
            else void runWithToast(onSyncPull, { failure: optionsToastText.syncPullFailed });
          },
          onRefresh: () => {
            void handleRefreshCheck();
          },
          onCreateBackup: () => {
            void runWithToast(onCreateBackup, { success: optionsToastText.createBackupSuccess, failure: optionsToastText.createBackupFailed });
          },
        },
        data.settings,
        loading,
        data.compare.status,
        refreshState
      ),
    [onCreateBackup, onSyncPull, onSyncPush, data.settings, loading, data.compare.status, refreshState, pushConfirm, pullConfirm, runWithToast, handleRefreshCheck]
  );

  // 大状态动作按钮：上传/下载复用同一套二次确认锚点，其余直接执行
  const handlePrimaryAction = useCallback(
    (action: PopupSyncPresentation['action'], anchor?: HTMLElement) => {
      if (action === 'push') {
        if (anchor) pushConfirm.open(anchor);
        else void runWithToast(onSyncPush, { failure: optionsToastText.syncPushFailed });
        return;
      }
      if (action === 'pull') {
        if (anchor) pullConfirm.open(anchor);
        else void runWithToast(onSyncPull, { failure: optionsToastText.syncPullFailed });
        return;
      }
      if (action === 'merge') {
        void runWithToast(onSyncMerge, { failure: optionsToastText.syncMergeFailed });
        return;
      }
      if (action === 'retry') {
        void handleRefreshCheck();
        return;
      }
      if (action === 'configure') {
        onOpenCloudSettings();
      }
    },
    [onOpenCloudSettings, handleRefreshCheck, onSyncMerge, onSyncPull, onSyncPush, pullConfirm, pushConfirm, runWithToast]
  );

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const results = await extensionApi.searchBookmarks(searchQuery, { searchUrl: true });
        setSearchResults(results);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : '搜索失败');
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const openBookmark = useCallback((url: string) => {
    window.open(url, '_blank');
  }, []);

  const layoutProps = {
    presentation,
    quickActions,
    onPrimaryAction: handlePrimaryAction,
    onOpenReview,
    onOpenInbox,
    showInbox,
    inboxBadge,
    inboxDisabled,
    loading,
  };

  return (
    <div className="flex h-full w-full flex-col bg-muted text-foreground">
      <header className="flex h-12 items-center justify-between border-b border-border/80 bg-card/95 px-3">
        <BrandMark compact />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="搜索书签" className="h-10 w-10" onClick={() => setSearchOpen(!searchOpen)}>
            <Search className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" aria-label="打开设置" className="h-10 w-10" onClick={onOpenSettings}>
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {searchOpen && (
        <div className="border-b border-border/80 bg-card/95 px-3 py-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索书签..."
              aria-label="搜索书签"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 pl-9 pr-10"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="清除搜索"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {searchLoading && (
            <div className="py-3 text-center text-xs text-muted-foreground">
              <Loader2 className="mx-auto h-4 w-4 animate-spin" />
            </div>
          )}

          {searchError && <div className="py-3 text-center text-xs text-destructive">{searchError}</div>}

          {!searchLoading && searchResults.length > 0 && (
            <div className="max-h-48 overflow-y-auto py-2">
              {searchResults.map((result) => (
                <button
                  key={result.id}
                  onClick={() => openBookmark(result.url)}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Search className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{result.title}</div>
                    <div className="truncate text-xs text-muted-foreground">{result.path}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {!searchLoading && searchQuery && searchResults.length === 0 && !searchError && (
            <div className="py-3 text-center text-xs text-muted-foreground">未找到匹配的书签</div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {isBootstrapping ? (
          <div className="flex flex-col gap-3 px-3 py-3">
            <Skeleton className="mx-auto h-32 w-32 rounded-full" />
            <Skeleton className="mx-auto h-4 w-24" />
            <Skeleton className="mx-auto h-3 w-40" />
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-[54px] rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-3 py-3">
            {data.syncState.progress ? (
              <div className="flex flex-col gap-1 rounded-lg border border-border bg-card px-3 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-primary">{getSyncProgressLabel(data.syncState.progress.phase)}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {data.syncState.progress.processed}/{data.syncState.progress.total}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                    style={{
                      width:
                        data.syncState.progress.total > 0
                          ? `${(data.syncState.progress.processed / data.syncState.progress.total) * 100}%`
                          : '0%',
                    }}
                  />
                </div>
              </div>
            ) : null}
            {popupLayout === 'queue' ? <PopupQueueBody {...layoutProps} /> : <PopupRingBody {...layoutProps} />}
          </div>
        )}
      </div>

      <ConfirmPopover
        open={pushConfirm.isOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) pushConfirm.close();
        }}
        anchor={pushConfirm.anchor}
        title={optionsConfirmText.syncPush.title}
        description={optionsConfirmText.syncPush.description}
        confirmText={optionsConfirmText.syncPush.confirm}
        tone="danger"
        pending={loading === 'syncPush'}
        onConfirm={() => {
          pushConfirm.close();
          void runWithToast(onSyncPush, { failure: optionsToastText.syncPushFailed });
        }}
      />

      <ConfirmPopover
        open={pullConfirm.isOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) pullConfirm.close();
        }}
        anchor={pullConfirm.anchor}
        title={optionsConfirmText.syncPull.title}
        description={optionsConfirmText.syncPull.description}
        confirmText={optionsConfirmText.syncPull.confirm}
        tone="danger"
        pending={loading === 'syncPull'}
        onConfirm={() => {
          pullConfirm.close();
          void runWithToast(onSyncPull, { failure: optionsToastText.syncPullFailed });
        }}
      />
    </div>
  );
}
