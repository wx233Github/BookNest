import { AlertCircle, Check, Loader2, RefreshCw, ArrowDownToLine, ArrowLeft, ArrowUp, ChevronDown, FilePlus2, FolderMinus, GitMerge, ListFilter, PencilLine, ShieldCheck, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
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
    handleSyncPull,
    handleSyncPush,
    isBootstrapping,
    isCloudReady,
    loading,
    pinScrollToTopInline,
    setShowMoreSyncActions,
    setShowSyncDetails,
    setShowSyncTypeFilter,
    setSyncDetailFilter,
    setSyncDetailLimit,
    setSyncDetailNodeType,
    showMoreSyncActions,
    showScrollToTop,
    showSyncDetails,
    showSyncTypeFilter,
    syncCenter,
    syncCheckFeedback,
    syncCheckState,
    syncDetailFilter,
    syncDetailItems,
    syncDetailNodeType,
    syncDetailTotal,
    syncDetailsTopRef,
  } = page;

  return (
<SectionCard>
  {isBootstrapping ? (
    <div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-28 w-full" /></div>
  ) : showSyncDetails ? (
    <div ref={syncDetailsTopRef}>
      <button onClick={() => setShowSyncDetails(false)} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground"><ArrowLeft className="h-4 w-4" />返回同步中心</button>
      <div className="flex items-start justify-between gap-3"><div><div className="text-base font-semibold text-foreground">差异详情</div><p className="mt-1 text-xs leading-5 text-muted-foreground">用于确认同步影响范围，不需要逐项处理。</p></div><div className="relative shrink-0"><Button variant={syncDetailNodeType === 'all' ? 'ghost' : 'secondary'} size="icon" className="h-9 w-9" onClick={() => setShowSyncTypeFilter((open) => !open)} title="筛选书签或文件夹" aria-label="筛选书签或文件夹"><ListFilter className="h-4 w-4" /></Button>{showSyncTypeFilter ? <div className="absolute right-0 top-10 z-20 w-32 rounded-lg border border-border bg-card p-1 shadow-md">{([{ id: 'all', label: '全部类型' }, { id: 'bookmark', label: '书签' }, { id: 'folder', label: '文件夹' }] as const).map((type) => <button key={type.id} className={cn('block w-full rounded-md px-3 py-2 text-left text-sm font-medium', syncDetailNodeType === type.id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground')} onClick={() => { setSyncDetailNodeType(type.id); setSyncDetailLimit(30); setShowSyncTypeFilter(false); }}>{type.label}</button>)}</div> : null}</div></div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {([{ id: 'all', label: `全部 ${data.compare.differences.length}` }, { id: 'local', label: `本地新增 ${syncCenter.localCount}` }, { id: 'remote', label: `云端独有 ${syncCenter.remoteCount}` }] as const).map((filter) => <Button key={filter.id} variant={syncDetailFilter === filter.id ? 'default' : 'secondary'} size="sm" className="min-w-0 px-2" onClick={() => { setSyncDetailFilter(filter.id); setSyncDetailLimit(30); }}>{filter.label}</Button>)}
      </div>
          <div className="mt-3 divide-y divide-border/50 pb-4">
        {syncDetailItems.map((diff) => {
          const isLocal = diff.type === 'added';
          const isFolder = diff.bookmark.type === 'folder';
          const Icon = isLocal ? FilePlus2 : isFolder ? FolderMinus : PencilLine;
          return <div key={`${diff.type}-${diff.bookmark.id}`} className="flex items-start gap-3 py-3"><div className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', isLocal ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}><Icon className="h-4 w-4" /></div><div className="min-w-0"><div className="text-xs font-medium text-muted-foreground">{isLocal ? '本地新增' : diff.type === 'deleted' ? '云端独有' : '已修改'}</div><div className="mt-1 truncate text-sm font-semibold text-foreground">{diff.bookmark.title}</div><div className="mt-1 text-xs text-muted-foreground">{isFolder ? '文件夹' : '书签'}</div></div></div>;
        })}
      </div>
      {syncDetailItems.length === 0 ? <div className="py-8 text-center text-sm text-muted-foreground">没有符合当前筛选条件的差异。</div> : null}
          {syncDetailItems.length < syncDetailTotal ? <div className="mt-4 flex items-center gap-2"> <Button variant="outline" className="min-w-0 flex-1" onClick={() => setSyncDetailLimit((current) => current + 30)}>加载更多（{syncDetailItems.length} / {syncDetailTotal}）</Button>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div> : <div className="mt-4 flex items-center justify-center gap-2"> <div className="text-center text-xs text-muted-foreground">共 {syncDetailTotal} 项差异</div>{pinScrollToTopInline ? <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}</div>}
          {showScrollToTop && !pinScrollToTopInline ? <Button variant="outline" size="icon" className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-4 z-30 h-10 w-10 rounded-lg border-border bg-card/95 shadow-md backdrop-blur" onClick={() => syncDetailsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} title="返回顶部" aria-label="返回顶部"><ArrowUp className="h-3.5 w-3.5" /></Button> : null}
        </div>
  ) : (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3"><div><div className="text-base font-semibold text-foreground">{syncCenter.hasDifferences ? '同步需要处理' : '同步正常'}</div><p className="mt-1 text-sm text-muted-foreground">{syncCenter.hasDifferences ? '本地与云端内容不一致' : '本地与云端没有差异'}</p></div>{syncCenter.hasDifferences ? <Badge variant="warning">{data.compare.differences.length} 项差异</Badge> : <Check className="h-5 w-5 text-success" />}</div>
      <div className="grid grid-cols-2 divide-x divide-border/50 rounded-xl bg-muted/40"><div className="px-4 py-3"><div className="text-xl font-semibold text-primary">{syncCenter.hasDifferences ? syncCenter.localCount : data.snapshot.counts.bookmarks}</div><div className="mt-1 text-xs text-muted-foreground">{syncCenter.hasDifferences ? '本地新增' : '本地书签'}</div></div><div className="px-4 py-3"><div className="text-xl font-semibold text-foreground">{syncCenter.hasDifferences ? syncCenter.remoteCount : data.compare.remoteManifest?.bookmarkCount ?? '-'}</div><div className="mt-1 text-xs text-muted-foreground">{syncCenter.hasDifferences ? '云端独有' : '云端书签'}</div></div></div>
       {syncCenter.hasDifferences ? <div className="grid grid-cols-2 gap-2"><Button className="h-11" onClick={handleSyncPull} disabled={!areCloudActionsAvailable || Boolean(loading)}><ArrowDownToLine className="h-4 w-4" />下载到本地</Button><Button variant="secondary" className="h-11" onClick={() => setShowSyncDetails(true)}><ListFilter className="h-4 w-4" />查看差异</Button></div> : <div className="space-y-2"><Button variant="outline" className={cn('h-11 w-full', syncCheckFeedback.buttonClassName)} onClick={handleRefreshStatus} disabled={!isCloudReady || Boolean(loading) || syncCheckState === 'checking'}>{syncCheckState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin" /> : syncCheckState === 'success' ? <Check className="h-4 w-4" /> : syncCheckState === 'error' ? <AlertCircle className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}{syncCheckFeedback.label}</Button>{syncCheckFeedback.detail ? <p className="text-center text-xs font-medium leading-5 text-muted-foreground">{syncCheckFeedback.detail}</p> : null}</div>}
      <div className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground"><div className="flex items-center gap-2 font-medium text-foreground"><ShieldCheck className={cn('h-4 w-4', draft.general.backupOnSync ? 'text-success' : 'text-muted-foreground')} />{draft.general.backupOnSync ? '同步保护已开启' : '同步保护未开启'}</div><div className="mt-1">{draft.general.backupOnSync ? '同步前自动创建云端备份。' : '可在“备份与恢复”中开启同步前备份。'}</div></div>
      <div className="border-t border-border/50 pt-2"><button onClick={() => setShowMoreSyncActions(!showMoreSyncActions)} className="flex w-full items-center justify-between px-1 py-2 text-sm font-semibold text-muted-foreground">更多同步操作<ChevronDown className={cn('h-4 w-4 transition-transform', showMoreSyncActions && 'rotate-180')} /></button>{showMoreSyncActions ? <div className="grid grid-cols-2 gap-2 pt-2"><Button variant="outline" onClick={handleSyncPush} disabled={!areCloudActionsAvailable || Boolean(loading)}><Upload className="h-4 w-4" />上传到云端</Button><Button variant="outline" onClick={handleSyncMerge} disabled={!areCloudActionsAvailable || Boolean(loading)}><GitMerge className="h-4 w-4" />合并同步</Button></div> : null}</div>
    </div>
  )}
</SectionCard>
  );
}
