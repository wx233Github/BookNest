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
import { popupViewMeta } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';
import { getPopupActivityBadge, getPopupQuickActions, getPopupRecentActivity, getPopupStats, getPopupStatus } from '@/lib/view-models';
import { cn, formatRelative } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  onSyncPush: () => void;
  onSyncPull: () => void;
  onRefresh: () => void;
  onCreateBackup: () => void;
  showInbox: boolean;
  inboxBadge?: string | null;
  inboxDisabled?: boolean;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const status = useMemo(() => getPopupStatus(data.compare.status), [data.compare.status]);

  const stats = useMemo(() => getPopupStats(data, data.localChange), [data, data.localChange]);

  const quickActions = useMemo(
    () =>
      getPopupQuickActions({
        onSyncPush,
        onSyncPull,
        onRefresh,
        onCreateBackup,
      }, data.settings, loading, data.compare.status),
    [onCreateBackup, onRefresh, onSyncPull, onSyncPush, data.settings, loading, data.compare.status]
  );
  const logs = getPopupRecentActivity(data.logs);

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
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSearchOpen(!searchOpen)}>
            <Search className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={onOpenSettings}>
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
              className="h-9 pl-9 pr-8"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
                  <span className="text-[10px] text-muted-foreground">点击设置 WebDAV</span>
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
                <span className="text-[10px] text-muted-foreground">{data.syncState.progress.processed}/{data.syncState.progress.total}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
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
              <div className={cn('grid gap-2', showInbox ? 'grid-cols-2' : 'grid-cols-1')}>
                <Button variant="outline" onClick={onOpenReview} className="h-9 w-full rounded-lg text-sm" disabled={Boolean(loading)}>
                  {loading === 'openReview' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />} {popupViewMeta.reviewButtonLabel}
                </Button>
                {showInbox ? (
                  <Button
                    variant="outline"
                    onClick={onOpenInbox}
                    className="relative h-9 w-full rounded-lg px-3 text-sm"
                    disabled={inboxDisabled || Boolean(loading && loading !== 'openInbox')}
                    title={inboxDisabled ? '当前没有待处理书签' : undefined}
                  >
                    <Inbox className="h-4 w-4" /> 书签箱
                    {inboxBadge ? (
                      <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold leading-5 text-destructive-foreground">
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
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-primary" onClick={onOpenLogs}>
              {popupViewMeta.recentActivityActionLabel}
            </Button>
          </div>
          <div className="space-y-2.5">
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
                  title={item.message}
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
    </div>
  );
}
