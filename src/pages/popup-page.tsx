import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Settings,
  Bookmark,
  Cloud,
  PenLine,
  Loader2,
  Inbox,
  Search,
  X,
  ExternalLink,
} from 'lucide-react';
import { popupViewMeta, optionsConfirmText, optionsToastText } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';
import { getPopupActivityBadge, getPopupQuickActions, getPopupRecentActivity, getPopupStats, getPopupStatus } from '@/lib/view-models';
import { cn, formatRelative } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmPopover } from '@/components/ui/confirm-popover';
import { useConfirmRequest } from '@/lib/use-confirm-request';
import { useOptionalToast } from '@/components/ui/toast';
import { ActivityItem } from '@/components/activity-item';
import { BrandMark } from '@/components/brand-mark';
import { MiniStatCard } from '@/components/mini-stat-card';
import { QuickActionGrid } from '@/components/quick-action-grid';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import type { SearchResult } from '@/core/services/bookmark-search';
import { extensionApi } from '@/lib/extension';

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
  onOpenLogs: () => void;
  onOpenReview: () => void;
  onOpenInbox: () => void;
  onSyncPush: () => void | Promise<void>;
  onSyncPull: () => void | Promise<void>;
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
  // 上传到云端会不可逆覆盖云端，点击后用锚定小弹窗二次确认（与 options 页同一契约）
  const pushConfirm = useConfirmRequest();
  // 下载会按云端结构整体重建本地（本地独有条目会消失），同样要二次确认
  const pullConfirm = useConfirmRequest();
  const [showAllActivity, setShowAllActivity] = useState(false);
  const toastApi = useOptionalToast();
  const notify = toastApi?.notify;

  // 快捷动作结束即弹顶部 toast：popup 关闭后「最近活动」就看不到了，失败附日志提示与重试
  const runWithToast = useCallback(
    // success 只给需要确认的动作用；同步成功由状态区自己表达，不弹窗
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
        });
      }
    },
    [notify]
  );

  const status = useMemo(() => getPopupStatus(data.compare.status), [data.compare.status]);

  const stats = useMemo(() => getPopupStats(data, data.localChange), [data, data.localChange]);

  const quickActions = useMemo(
    () =>
      getPopupQuickActions({
        onSyncPush: (anchor?: HTMLElement) => {
          if (anchor) pushConfirm.open(anchor);
          else void runWithToast(onSyncPush, { failure: optionsToastText.syncPushFailed });
        },
        onSyncPull: (anchor?: HTMLElement) => {
          if (anchor) pullConfirm.open(anchor);
          else void runWithToast(onSyncPull, { failure: optionsToastText.syncPullFailed });
        },
        onRefresh: () => {
          void runWithToast(onRefresh, { success: optionsToastText.syncRefreshSuccess, failure: optionsToastText.syncRefreshFailed });
        },
        onCreateBackup: () => {
          void runWithToast(onCreateBackup, { success: optionsToastText.createBackupSuccess, failure: optionsToastText.createBackupFailed });
        },
      }, data.settings, loading, data.compare.status),
    [onCreateBackup, onRefresh, onSyncPull, onSyncPush, data.settings, loading, data.compare.status, pushConfirm, pullConfirm, runWithToast]
  );
  const allActivity = useMemo(() => getPopupRecentActivity(data.logs, Infinity), [data.logs]);
  const hasMoreActivity = allActivity.length > popupViewMeta.recentActivityLimit;
  const logs = showAllActivity ? allActivity : allActivity.slice(0, popupViewMeta.recentActivityLimit);
  // 未配置时统计区已有整块虚线卡作为入口，这里只补「已配置但连不上」的显眼动作，避免重复表达
  const cloudNeedsAttention = stats.remoteBookmarks.isConfigured && data.compare.status === 'remote_error';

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

  return (
    <div className="flex h-full w-full flex-col bg-muted text-foreground">
      <header className="flex h-12 items-center justify-between border-b border-border/80 bg-card/95 px-3">
        <BrandMark compact />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => setSearchOpen(!searchOpen)}>
            <Search className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-10 w-10" onClick={onOpenSettings}>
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

          {searchError && (
            <div className="py-3 text-center text-xs text-destructive">{searchError}</div>
          )}

          {!searchLoading && searchResults.length > 0 && (
            <div className="max-h-48 overflow-y-auto py-2">
              {searchResults.map((result) => (
                <button
                  key={result.id}
                  onClick={() => openBookmark(result.url)}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                >
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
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
        <section className="grid grid-cols-2 gap-2.5 px-3 py-3">
          {isBootstrapping ? (
            Array.from({ length: 2 }).map((_, index) => (
              <div key={index} className="rounded-xl border border-border bg-card p-3 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-4 rounded-full" />
                </div>
                <Skeleton className="h-6 w-20" />
                <Skeleton className="mt-2 h-3 w-24" />
              </div>
            ))
          ) : (
            <>
              <MiniStatCard
                label={popupViewMeta.localBookmarksLabel}
                value={stats.localBookmarks.value}
                helper={stats.localBookmarks.helper}
                icon={Bookmark}
              />
              {stats.remoteBookmarks.isConfigured ? (
                <MiniStatCard
                  label={popupViewMeta.remoteBookmarksLabel}
                  value={stats.remoteBookmarks.value}
                  helper={stats.remoteBookmarks.helper}
                  icon={Cloud}
                />
              ) : (
                <button
                  onClick={onOpenCloudSettings}
                  className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-3 text-left transition-colors hover:bg-primary/10"
                >
                  <Cloud className="mb-1 h-5 w-5 text-primary" />
                  <span className="text-xs font-medium text-primary">配置云同步</span>
                  <span className="text-[11px] text-muted-foreground">点击设置 WebDAV</span>
                </button>
              )}
            </>
          )}
        </section>

        <section className="flex items-center justify-between border-t border-border/70 px-3 pb-2 pt-3">
          {isBootstrapping ? (
            <div className="flex items-center gap-2">
              <Skeleton className="h-2 w-2 rounded-full" />
              <Skeleton className="h-3 w-12" />
            </div>
          ) : data.syncState.progress ? (
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-primary">{getSyncProgressLabel(data.syncState.progress.phase)}</span>
                <span className="text-[11px] text-muted-foreground">{data.syncState.progress.processed}/{data.syncState.progress.total}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                  style={{
                    width: data.syncState.progress.total > 0
                      ? `${(data.syncState.progress.processed / data.syncState.progress.total) * 100}%`
                      : '0%',
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className={cn('h-2 w-2 rounded-full', status.dot)} />
              <span className={cn('text-xs font-semibold', status.color)}>{status.label}</span>
            </div>
          )}
          <div className="text-xs font-semibold text-muted-foreground">{popupViewMeta.quickActionsTitle}</div>
        </section>

        <section className="px-3 pb-3">
          {isBootstrapping ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-8 rounded-md border border-border bg-card/80" />
                ))}
              </div>
              <Skeleton className="h-9 rounded-lg" />
            </div>
          ) : (
            <div className="space-y-3">
              <QuickActionGrid actions={quickActions} />
              {cloudNeedsAttention ? (
                <Button className="h-10 w-full rounded-lg" onClick={onOpenCloudSettings}>
                  <Cloud className="h-4 w-4" />
                  检查云同步连接
                </Button>
              ) : null}
              <div className={cn('grid gap-2', showInbox ? 'grid-cols-2' : 'grid-cols-1')}>
                <Button variant="outline" onClick={onOpenReview} className="h-10 w-full rounded-lg text-sm" disabled={Boolean(loading)}>
                  {loading === 'openReview' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />} {popupViewMeta.reviewButtonLabel}
                </Button>
                {showInbox ? (
                  <Button
                    variant="outline"
                    onClick={onOpenInbox}
                    className="relative h-10 w-full rounded-lg px-3 text-sm"
                    disabled={inboxDisabled || Boolean(loading && loading !== 'openInbox')}
                    title={inboxDisabled ? '当前没有待处理书签' : undefined}
                  >
                    <Inbox className="h-4 w-4" /> 书签箱
                    {inboxBadge ? (
                      <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-5 text-destructive-foreground">
                        {inboxBadge}
                      </span>
                    ) : null}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </section>

        <section className="px-3 py-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-sm font-semibold text-foreground">{popupViewMeta.recentActivityTitle}</div>
            {hasMoreActivity ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-primary"
                onClick={() => setShowAllActivity((previous) => !previous)}
              >
                {showAllActivity ? popupViewMeta.recentActivityCollapseLabel : popupViewMeta.recentActivityActionLabel}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-primary" onClick={onOpenLogs}>
                {popupViewMeta.recentActivityActionLabel}
              </Button>
            )}
          </div>
          <div className={cn(isBootstrapping ? 'space-y-2.5' : 'divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-card shadow-sm')}>
            {isBootstrapping ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                    <Skeleton className="h-6 w-12 rounded-full" />
                  </div>
                </div>
              ))
            ) : logs.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                暂无记录
              </div>
            ) : (
              logs.map((item) => (
                <ActivityItem
                  key={item.id}
                  variant="joined"
                  title={item.message}
                  detail={item.message}
                  time={formatRelative(item.at)}
                  badge={
                    <Badge variant={getPopupActivityBadge(item).variant}>
                      {getPopupActivityBadge(item).label}
                    </Badge>
                  }
                />
              ))
            )}
          </div>
        </section>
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
