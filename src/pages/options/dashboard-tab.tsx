import { useEffect, useState } from 'react';
import { AlertCircle, Check, ChevronRight, Loader2, RefreshCw, ArrowDownToLine, ArrowLeft, ArrowUp, FilePlus2, FolderMinus, GitMerge, PencilLine, Upload } from 'lucide-react';
import { cn, formatRelative } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getSyncCenterCard, getSyncDetailDirectionCounts, getDiffCategory, type SyncDetailDirection, type SyncDiffCategory } from '@/lib/sync-center-view-model';
import { useSyncCenterRuntime } from '@/lib/use-sync-center-runtime';
import { buildSyncTimeline } from '@/lib/sync-timeline';
import { Skeleton } from '@/components/ui/skeleton';

import type { OptionsPageState } from './use-options-page-state';

/** dashboard 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function DashboardTab({ page }: { page: OptionsPageState }) {
  const {
    areCloudActionsAvailable,
    data,
    draft,
    handleRefreshStatus,
    handleSyncMerge,
    isBootstrapping,
    isCloudReady,
    loading,
    pinScrollToTopInline,
    requestSyncPush,
    requestSyncPull,
    requestTabChange,
    setShowSyncDetails,
    setSyncDetailFilter,
    setSyncDetailLimit,
    setSyncDetailNodeType,
    showScrollToTop,
    showSyncDetails,
    syncCenter,
    syncCheckFeedback,
    syncCheckState,
    syncDetailFilter,
    syncDetailItems,
    syncDetailNodeType,
    syncDetailTotal,
    syncDetailsTopRef,
    onDraftChange,
  } = page;

  const localBookmarkCount = data.snapshot.counts.bookmarks;
  // 差异详情筛选项按「条目」计数（含文件夹），与下方列表、「全部」及底部「共 N 项」同一口径
  const detailCounts = getSyncDetailDirectionCounts(data.compare.differences);
  // 分类标签只在非零时出现；「全部」常驻。分类由三方判定的 side 决定，避免只改一侧被说成「两边都有改动」
  const diffCategoryLabel: Record<SyncDiffCategory, string> = {
    localAdded: '本地新增',
    localModified: '本地修改',
    localDeleted: '本地已删除',
    remoteOnly: '云端独有',
    remoteModified: '云端修改',
    remoteDeleted: '云端删除',
    both: '两边都有改动',
  };
  const detailChips = ([
    { id: 'all' as const, label: `全部 ${detailCounts.all}`, show: true },
    ...(['localAdded', 'localModified', 'localDeleted', 'remoteOnly', 'remoteModified', 'remoteDeleted', 'both'] as const).map((id) => ({
      id,
      label: `${diffCategoryLabel[id]} ${detailCounts[id]}`,
      show: detailCounts[id] > 0,
    })),
  ]).filter((chip) => chip.show);

  // 后台同步进度 / 完成态停留 / 检查中降级：整套状态机收在 lib 里，页面只管布局
  const { syncRuntime, shownProgress, isHoldingCompletion, syncAction, isVerifying } = useSyncCenterRuntime({
    loadingKey: loading,
    progress: data.syncState.progress,
    checking: syncCheckState === 'checking' || loading === 'refresh',
  });

  // 每 30 秒重算一次「下次约 X 分钟」，让倒计时不会一直停在打开页面时的数字
  const [, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setClockTick((tick) => tick + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  // 卡片上的所有文案与数字都由纯函数算：派生逻辑不再散在 JSX 上方
  const {
    layout,
    conclusionIsAligned,
    statusTone,
    statusGlyph,
    busy,
    headerTitle,
    progressLabel,
    barPercent,
    hasRealProgress,
    donePhases,
    barLocal,
    barRemote,
    differenceLabel,
    diffRows,
    actionLabel: syncActionLabel,
    primaryActionLabel: primaryStrategyLabel,
    primaryAction,
    rhythmItems,
    lastDurationMs,
  } = getSyncCenterCard({
    compare: data.compare,
    syncState: data.syncState,
    general: draft.general,
    localBookmarkCount,
    shownProgress,
    isHoldingCompletion,
    syncAction,
    lastRuntimeDurationMs: syncRuntime?.lastDurationMs,
  });

  // 主按钮点了就按「这次实际的方向」执行，跟按钮上「同步 · 上传 / 同步 · 下载 / 合并冲突」一致
  const handlePrimarySync = (event: { currentTarget: HTMLButtonElement }) => {
    if (primaryAction === 'push') { requestSyncPush(event.currentTarget); return; }
    if (primaryAction === 'pull') { requestSyncPull(event.currentTarget); return; }
    handleSyncMerge();
  };

  // 最近同步时间线：只取带结构化 meta 的同步记录，最多 4 条
  const syncTimeline = buildSyncTimeline(data.logs, 4);
  const formatDuration = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);

  const pillClassName = 'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-none';
  const headerPill = isVerifying
    ? <span className={cn(pillClassName, 'bg-muted text-muted-foreground')}>核对中</span>
    : busy
      ? <span className={cn(pillClassName, 'bg-[hsl(var(--primary)/0.1)] text-primary')}>{progressLabel}</span>
      : layout === 'differences'
        ? <button type="button" onClick={() => setShowSyncDetails(true)} className={cn(pillClassName, 'bg-[hsl(var(--warning)/0.12)] text-[hsl(var(--warning))] hover:bg-[hsl(var(--warning)/0.18)]')}>{differenceLabel}<ChevronRight className="h-3 w-3" /></button>
        : layout === 'remote_missing' ? <span className={cn(pillClassName, 'bg-muted text-muted-foreground')}>未上传</span>
          : layout === 'connection_error' ? <span className={cn(pillClassName, 'bg-muted text-muted-foreground')}>读取失败</span>
            : layout === 'not_configured' ? <span className={cn(pillClassName, 'bg-muted text-muted-foreground')}>未配置</span>
              : conclusionIsAligned ? <span className={cn(pillClassName, 'bg-success/12 text-success')}>已同步</span> : null;

  // 摘要行：两端条数，只在有可比数据时出现
  const summaryRow = (
    <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
      <b className="text-[13px] font-bold text-foreground">{barLocal}</b>本地
      <span className="text-border">·</span>
      <b className="text-[13px] font-bold text-foreground">{barRemote}</b>云端
    </p>
  );

  // 差异行：类别与计数由 view-model 给，这里只挂按钮（按钮是交互，不属于展示模型）
  const rowActionClass = 'ml-auto h-7 shrink-0 rounded-md px-2 text-[11.5px] font-bold';
  const rowActions: Record<string, React.ReactNode> = {
    localAdded: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>上传</Button>,
    localModified: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>上传</Button>,
    localDeleted: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-[hsl(var(--destructive)/0.1)] text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive)/0.16)]')} onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>删除云端</Button>,
    remoteOnly: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={(event) => requestSyncPull(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>下载</Button>,
    remoteModified: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={(event) => requestSyncPull(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>下载</Button>,
    remoteDeleted: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={(event) => requestSyncPull(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>下载</Button>,
    both: <Button variant="ghost" size="sm" className={cn(rowActionClass, 'bg-primary/10 text-primary hover:bg-primary/15')} onClick={handleSyncMerge} disabled={!areCloudActionsAvailable || Boolean(loading)}>合并</Button>,
  };
  const diffRowList = diffRows.map((row) => ({ ...row, action: rowActions[row.key] }));

  // 检查同步状态：按钮文案与配色必须同帧切换，否则成功态的绿会拖进「正在检查」的头 150ms
  const checkButton = (
    <Button variant="outline" className={cn('mt-3.5 h-[38px] w-full transition-none', syncCheckFeedback.buttonClassName)} onClick={handleRefreshStatus} disabled={!isCloudReady || Boolean(loading) || syncCheckState === 'checking'}>{syncCheckState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin" /> : syncCheckState === 'success' ? <Check className="h-4 w-4" /> : syncCheckState === 'error' ? <AlertCircle className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}{syncCheckFeedback.label}</Button>
  );

  const secondarySyncButtons = (
    <div className="mt-2 grid grid-cols-3 gap-2">
      <Button variant="outline" className="h-[34px] px-2 text-[12px]" onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}><Upload className="h-3.5 w-3.5" />上传</Button>
      <Button variant="outline" className="h-[34px] px-2 text-[12px]" onClick={(event) => requestSyncPull(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>{loading === 'syncPull' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowDownToLine className="h-3.5 w-3.5 text-[hsl(var(--destructive))]" />}下载</Button>
      <Button variant="outline" className="h-[34px] px-2 text-[12px]" onClick={handleSyncMerge} disabled={!areCloudActionsAvailable || Boolean(loading)}><GitMerge className="h-3.5 w-3.5" />合并</Button>
    </div>
  );

  // 信息区：三态各自的内容，位置固定
  const infoArea = isVerifying ? (
    <p className="mt-3 flex items-center gap-2 text-[11.5px] text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />正在核对云端…</p>
  ) : busy && shownProgress ? (
    <>
      <p className="mt-3 text-[11.5px] text-muted-foreground">{syncActionLabel}云端与本地{shownProgress.total > 0 ? ` · 共 ${shownProgress.total} 项` : ''}</p>
      {hasRealProgress ? (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${barPercent}%` }} /></div>
      ) : (
        // 等网络往返时走不确定态：让光带一直跑，而不是假装 0%
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted"><div className="progress-flow-indeterminate h-full w-1/3 rounded-full bg-primary" /></div>
      )}
      <div className="mt-2 flex gap-1.5">
        {(['读取', '写入', '完成'] as const).map((label, index) => (
          <div key={label} className="flex flex-1 items-center gap-1.5 text-[10.5px] text-muted-foreground/70">
            <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', index < donePhases ? 'bg-[hsl(var(--success))]' : index === donePhases ? 'bg-primary' : 'bg-muted')} />
            <span className={cn(index <= donePhases && 'font-bold text-muted-foreground')}>{index === 1 && shownProgress.phase === 'processing' && shownProgress.total > 0 ? `${label} ${shownProgress.processed}/${shownProgress.total}` : label}</span>
          </div>
        ))}
      </div>
    </>
  ) : isHoldingCompletion ? (
    <>
      {summaryRow}
      <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-success">{syncActionLabel}同步完成<span className="text-[11px] font-semibold text-muted-foreground">{lastDurationMs ? `用时 ${formatDuration(lastDurationMs)}` : '两端已一致'}</span></p>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-success/20"><div className="h-full w-full rounded-full bg-[hsl(var(--success))]" /></div>
    </>
  ) : layout === 'connection_error' ? (
    <p className="mt-3 text-[12px] leading-5 text-muted-foreground">无法读取云端数据，请检查 WebDAV 地址与账号。</p>
  ) : layout === 'not_configured' ? (
    <p className="mt-3 text-[12px] leading-5 text-muted-foreground">配置 WebDAV 后即可在设备之间同步书签。</p>
  ) : layout === 'remote_missing' ? (
    <p className="mt-3 text-[12px] leading-5 text-muted-foreground">本地有 {localBookmarkCount} 个书签，云端还没有可同步的数据。</p>
  ) : syncCenter.hasDifferences ? (
    <>
      {summaryRow}
      <div className="mt-2.5">
        {diffRowList.map((row) => (
          <div key={row.key} className="flex items-center gap-2 border-t border-border/70 py-2 first:border-t-0 text-[12.5px] text-foreground">
            <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold text-white', row.iconClass)}>{row.icon}</span>
            <span className="shrink-0 whitespace-nowrap">{row.label} <span className="font-bold">{row.count}</span> 项</span>
            <span className="ml-1 flex min-w-0 flex-1 gap-1 overflow-hidden">{row.chips.map((chip) => <span key={chip} className="whitespace-nowrap rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] text-muted-foreground">{chip}</span>)}</span>
            {row.action}
          </div>
        ))}
      </div>
    </>
  ) : (
    summaryRow
  );


  // 动作槽：永远在信息区下方，三态位置不变
  const actionSlot = busy ? (
    <Button variant="outline" className="mt-3.5 h-[38px] w-full" disabled>同步中…</Button>
  ) : layout === 'not_configured' ? (
    <Button className="mt-3.5 h-[38px] w-full" onClick={() => requestTabChange('cloud')}>前往云端同步设置</Button>
  ) : layout === 'remote_missing' ? (
    <Button className="mt-3.5 h-[38px] w-full" onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}><Upload className="h-4 w-4" />上传到云端</Button>
  ) : layout === 'connection_error' ? (
    <Button variant="outline" className="mt-3.5 h-[38px] w-full" onClick={handleRefreshStatus} disabled={Boolean(loading) || syncCheckState === 'checking'}><RefreshCw className="h-4 w-4" />重新检查</Button>
  ) : syncCenter.hasDifferences ? (
    <>
      <Button className="mt-3.5 h-[38px] w-full" onClick={handlePrimarySync} disabled={!areCloudActionsAvailable || Boolean(loading)}><RefreshCw className="h-4 w-4" />{primaryStrategyLabel}</Button>
      <div className="mt-2 flex justify-center gap-4 text-[11.5px] text-muted-foreground">
        <button type="button" className="font-bold text-primary disabled:text-muted-foreground" onClick={(event) => requestSyncPush(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>仅上传</button>
        <button type="button" className="font-bold text-primary disabled:text-muted-foreground" onClick={(event) => requestSyncPull(event.currentTarget)} disabled={!areCloudActionsAvailable || Boolean(loading)}>仅下载</button>
        <button type="button" className="font-bold text-primary disabled:text-muted-foreground" onClick={handleSyncMerge} disabled={!areCloudActionsAvailable || Boolean(loading)}>仅合并</button>
      </div>
    </>
  ) : (
    <>
      {checkButton}
      {secondarySyncButtons}
    </>
  );

  const timelineSection = syncTimeline.length > 0 ? (
    <div className="mt-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="mb-1 text-[12px] font-bold text-foreground">最近同步</div>
      {syncTimeline.map((row) => (
        <div key={row.id} className="flex items-center gap-2 border-t border-border/60 py-[7px] text-[11.5px] text-muted-foreground first:border-t-0">
          <span className="w-[68px] shrink-0 whitespace-nowrap text-[11px] font-semibold text-muted-foreground/80">{formatRelative(row.at)}</span>
          <span className={cn('w-[34px] shrink-0 font-extrabold', row.actionLabel === '合并' ? 'text-primary' : row.actionLabel === '上传' ? 'text-[#0f766e]' : 'text-muted-foreground')}>{row.actionLabel}</span>
          <span className="min-w-0 flex-1 truncate">{row.detail}</span>
        </div>
      ))}
      <button type="button" className="mt-1 block w-full text-right text-[11px] font-bold text-primary" onClick={() => requestTabChange('logs')}>查看系统日志 ›</button>
    </div>
  ) : null;

  return (
<>
<SectionCard aria-busy={isVerifying}>
  {isBootstrapping ? (
    <div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-28 w-full" /></div>
  ) : showSyncDetails ? (
    <div ref={syncDetailsTopRef}>
      <button onClick={() => setShowSyncDetails(false)} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground"><ArrowLeft className="h-4 w-4" />返回同步中心</button>
      <div className="flex items-start justify-between gap-3"><div><div className="text-base font-semibold text-foreground">差异详情</div><p className="mt-1 text-xs leading-5 text-muted-foreground">用于确认同步影响范围，不需要逐项处理。</p></div><Select value={syncDetailNodeType} onValueChange={(value) => { setSyncDetailNodeType(value as 'all' | 'bookmark' | 'folder'); setSyncDetailLimit(30); }}><SelectTrigger className="h-9 w-[112px] shrink-0 text-[13px]" aria-label="筛选书签或文件夹"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部类型</SelectItem><SelectItem value="bookmark">书签</SelectItem><SelectItem value="folder">文件夹</SelectItem></SelectContent></Select></div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {detailChips.map((filter) => <Button key={filter.id} variant={syncDetailFilter === filter.id ? 'default' : 'secondary'} size="sm" className="min-w-0 px-2" onClick={() => { setSyncDetailFilter(filter.id as SyncDetailDirection); setSyncDetailLimit(30); }}>{filter.label}</Button>)}
      </div>
      <div className="mt-3 divide-y divide-border/50 pb-4">
        {syncDetailItems.map((diff) => {
          const category = getDiffCategory(diff);
          const isFolder = diff.bookmark.type === 'folder';
          const isLocalSide = category === 'localAdded' || category === 'localModified';
          const Icon = category === 'localAdded' ? FilePlus2 : category === 'localDeleted' || category === 'remoteOnly' ? FolderMinus : PencilLine;
          return <div key={`${diff.type}-${diff.bookmark.id}`} className="flex items-start gap-3 py-3"><div className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', isLocalSide ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}><Icon className="h-4 w-4" /></div><div className="min-w-0"><div className="text-xs font-medium text-muted-foreground">{diffCategoryLabel[category]}</div><div className="mt-1 truncate text-sm font-semibold text-foreground">{diff.bookmark.title}</div><div className="mt-1 break-words text-xs leading-5 text-muted-foreground">{isFolder ? '文件夹' : '书签'} · {diff.summary}</div></div></div>;
        })}
      </div>
      {syncDetailItems.length === 0 ? <div className="py-8 text-center text-sm text-muted-foreground">没有符合当前筛选条件的差异。</div> : null}
      {syncDetailItems.length < syncDetailTotal ? <div className="mt-4 flex items-center gap-2"> <Button variant="outline" className="min-w-0 flex-1" onClick={() => setSyncDetailLimit((current) => current + 30)}>加载更多（{syncDetailItems.length} / {syncDetailTotal}）</Button>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div> : <div className="mt-4 flex items-center justify-center gap-2"> <div className="text-center text-xs text-muted-foreground">共 {syncDetailTotal} 项差异</div>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div>}
      {showScrollToTop && !pinScrollToTopInline ? <Button variant="outline" size="icon" className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-4 z-30 h-10 w-10 rounded-lg border-border bg-card/95 shadow-md backdrop-blur" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}
    </div>
  ) : (
    <div>
      <div className="flex items-start gap-2.5">
        {isHoldingCompletion || (layout === 'in_sync' && !busy && !isVerifying)
          ? <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success"><Check className="h-4.5 w-4.5" /></div>
          : busy
            ? <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--primary)/0.12)] text-primary"><RefreshCw className="h-4 w-4 animate-spin" /></div>
            : <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-extrabold',
              isVerifying ? 'bg-muted text-muted-foreground' : statusTone === 'good' ? 'bg-success/15 text-success' : statusTone === 'bad' ? 'bg-[hsl(var(--destructive)/0.12)] text-[hsl(var(--destructive))]' : 'bg-[hsl(var(--warning)/0.14)] text-[hsl(var(--warning))]')}>{statusGlyph}</div>}
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold text-foreground">{headerTitle}</div>
        </div>
        {headerPill}
      </div>
      {infoArea}
      {actionSlot}
      {syncCheckFeedback.detail && !busy && !syncCenter.hasDifferences ? <p className="mt-2 text-center text-[11px] font-medium leading-4 text-muted-foreground">{syncCheckFeedback.detail}</p> : null}
      <p className="mt-3.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-dashed border-border pt-2.5 text-[11px] text-muted-foreground">{rhythmItems.map((item) => <span key={item}>{item}</span>)}</p>
    </div>
  )}
</SectionCard>
{isBootstrapping || showSyncDetails ? null : timelineSection}
{isBootstrapping || showSyncDetails ? null : (
  <SectionCard className="mt-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-foreground">Popup 外观</div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">选择浏览器工具栏弹窗的主体布局。</p>
      </div>
      <Select
        value={draft.general.popupLayout ?? 'ring'}
        onValueChange={(value) => {
          onDraftChange({
            ...draft,
            general: { ...draft.general, popupLayout: value === 'queue' ? 'queue' : 'ring' },
          });
        }}
      >
        <SelectTrigger className="h-9 w-[132px] shrink-0 text-[13px]" aria-label="Popup 布局">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ring">环盘（同步环）</SelectItem>
          <SelectItem value="queue">同步概览</SelectItem>
        </SelectContent>
      </Select>
    </div>
  </SectionCard>
)}
</>
  );
}
