import { Search, X } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { optionsLogsMeta } from '@/lib/app-config';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LogPlainRow } from '@/components/logs/log-plain-row';
import { cn } from '@/lib/utils';

import type { OptionsPageState } from './use-options-page-state';

/** logs 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function LogsTab({ page }: { page: OptionsPageState }) {
  const {
    clearLogAction,
    clearLogsConfirm,
    handleResetLogFilters,
    hasLogFilters,
    logDayGroups,
    logEmptyMessage,
    logFooterText,
    logKeyword,
    logLevel,
    logLevelLabel,
    logLevelOptions,
    logSummary,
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
      </div>

      {/* 计数只在这里出现一次：默认全量概览，筛选后是命中数 + 清除入口 */}
      {logSummary ? (
        <div className="flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-[12px] text-muted-foreground shadow-sm">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
          <span className="min-w-0 truncate font-semibold text-foreground tabular-nums">{logSummary.text}</span>
          {logSummary.action ? (
            <button
              type="button"
              onClick={() => {
                if (logSummary.action?.kind === 'toggleError') {
                  setLogLevel(logLevel === 'error' ? 'all' : 'error');
                  return;
                }
                handleResetLogFilters();
              }}
              className="-my-1 ml-auto shrink-0 rounded-md px-2 py-1 font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {logSummary.action.label}
            </button>
          ) : null}
        </div>
      ) : null}

      {logTimelineItems.length > 0 ? (
        <div className="overflow-hidden rounded-2xl bg-card shadow-sm">
          {logDayGroups.map((group) => (
            <section key={group.key}>
              {/* 日期只在这里出现：行内只留时分 */}
              <div className="flex items-center gap-2 border-y border-border/50 bg-muted/60 px-3 py-1.5 text-[11px] font-bold text-muted-foreground first:border-t-0">
                <span>{group.label}</span>
                {group.errorCount > 0 ? (
                  <span className="tabular-nums text-destructive">
                    {optionsLogsMeta.groupErrorCountTemplate.replace('{count}', String(group.errorCount))}
                  </span>
                ) : null}
                {group.warningCount > 0 ? (
                  <span className="tabular-nums text-[hsl(38_92%_32%)]">
                    {optionsLogsMeta.groupWarningCountTemplate.replace('{count}', String(group.warningCount))}
                  </span>
                ) : null}
              </div>
              {group.items.map((item) => (
                <LogPlainRow key={item.id} item={item} />
              ))}
            </section>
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

      {/* 清空日志是不可逆操作：放到列表末尾，不和筛选控件挤在一行 */}
      <div className={cn('flex flex-wrap items-center gap-2 px-1 text-[11px] leading-4 tabular-nums text-muted-foreground')}>
        {/* 统计与构建标记都不该被截断：窄屏换行，不省略 */}
        <span className="min-w-0 flex-1">{logFooterText}</span>
        {clearLogAction ? (
          <button
            type="button"
            className="ml-auto shrink-0 rounded-md px-2 py-1 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={(event) => clearLogsConfirm.open(event.currentTarget)}
            title={clearLogAction.label}
          >
            {clearLogAction.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}
