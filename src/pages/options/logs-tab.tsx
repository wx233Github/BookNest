import { Search, X } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { optionsLogsMeta } from '@/lib/app-config';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LogPlainRow } from '@/components/logs/log-plain-row';

import type { OptionsPageState } from './use-options-page-state';

/** logs 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function LogsTab({ page }: { page: OptionsPageState }) {
  const {
    clearLogAction,
    clearLogsConfirm,
    handleResetLogFilters,
    hasLogFilters,
    logEmptyMessage,
    logFilterSummary,
    logFooterText,
    logKeyword,
    logLevel,
    logLevelLabel,
    logLevelOptions,
    logOverview,
    logTimelineItems,
    setLogKeyword,
    setLogLevel,
  } = page;

  return (

  <div className="space-y-3">
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={logKeyword}
          onChange={(e) => setLogKeyword(e.target.value)}
          placeholder={optionsLogsMeta.searchPlaceholder}
          className="h-9 pl-8 pr-8 text-[13px]"
        />
        {logKeyword ? (
          <button
            type="button"
            onClick={() => setLogKeyword('')}
            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            title={optionsLogsMeta.clearSearchLabel}
            aria-label={optionsLogsMeta.clearSearchLabel}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select value={logLevel} onValueChange={(value) => setLogLevel(value as 'all' | 'info' | 'warning' | 'error')}>
        <SelectTrigger className="h-9 w-[104px] shrink-0 text-[13px]">
          <SelectValue placeholder={optionsLogsMeta.levelPlaceholder}>
            {logLevel === 'all' ? optionsLogsMeta.allLevelsLabel : logLevelLabel ?? optionsLogsMeta.levelPlaceholder}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {logLevelOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {clearLogAction ? (() => {
        const ClearIcon = clearLogAction.icon;
        return (
          <Button
            variant="outline"
            className="h-9 shrink-0 gap-1.5 border-border bg-card px-2.5 text-[12.5px] text-muted-foreground hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
            onClick={(event) => clearLogsConfirm.open(event.currentTarget)}
            title={clearLogAction.label}
          >
            <ClearIcon className="h-3.5 w-3.5" />
            {clearLogAction.label}
          </Button>
        );
      })() : null}
    </div>

    {logOverview.errorCount + logOverview.warningCount > 0 ? (
      <div className="flex w-full items-center gap-2 rounded-xl bg-card px-3 py-2 text-[12px] text-muted-foreground shadow-sm">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
        <span className="font-semibold text-foreground tabular-nums">{logOverview.errorCount} 错误</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{logOverview.warningCount} 警告</span>
        {/* 只有这枚按键可点：整行点击会让「查看统计」误触成切换筛选 */}
        <button
          type="button"
          onClick={() => setLogLevel(logLevel === 'error' ? 'all' : 'error')}
          className="-my-1 ml-auto shrink-0 rounded-md px-2 py-1 font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {logLevel === 'error' ? '显示全部' : '只看错误'}
        </button>
      </div>
    ) : null}

    {hasLogFilters ? (
      <div className="flex items-center gap-2 px-1 text-[11.5px] text-muted-foreground">
        <span className="tabular-nums">{logFilterSummary}</span>
        {logTimelineItems.length > 0 ? (
          <button
            type="button"
            onClick={handleResetLogFilters}
            className="ml-auto shrink-0 font-semibold text-primary"
          >
            {optionsLogsMeta.clearFilterLabel}
          </button>
        ) : null}
      </div>
    ) : null}

    {logTimelineItems.length > 0 ? (
      <div className="overflow-hidden rounded-2xl bg-card shadow-sm">
        {logTimelineItems.map((item) => (
          <LogPlainRow key={item.id} item={item} />
        ))}
      </div>
    ) : (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-card px-4 py-10 text-sm text-muted-foreground shadow-sm">
        <span>{logEmptyMessage}</span>
        {hasLogFilters ? (
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={handleResetLogFilters}>
            {optionsLogsMeta.clearFilterLabel}
          </Button>
        ) : null}
      </div>
    )}

    <div className="px-1 text-center text-[11px] tabular-nums text-muted-foreground">
      {logFooterText}
    </div>
  </div>

  );
}
