import { cn } from '@/lib/utils';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';

export type ReviewProgressState = {
  title: string;
  percent?: number;
  logs: string[];
  indeterminate?: boolean;
  trailingLabel?: string;
  processedCount?: number;
  totalCount?: number;
  speed?: string;
  remaining?: string;
  steps?: Array<{
    key: 'read' | 'prepare' | 'analyze' | 'write' | 'done';
    label: string;
    state: 'done' | 'active' | 'pending';
    detail?: string;
  }>;
  currentStepLabel?: string;
  runtimeCard?: ReviewRuntimeCardState;
  error?: string;
  onRetry?: () => void;
  onCancel?: () => void;
};

export function ReviewProgressCard({
  state,
  className,
  embedded = false,
  floating = false,
  onCancel,
  onRetry,
}: {
  state: ReviewProgressState;
  className?: string;
  embedded?: boolean;
  floating?: boolean;
  onCancel?: () => void;
  onRetry?: () => void;
}) {
  const hasError = Boolean(state.error);
  const currentStep = state.steps?.find((step) => step.state === 'active');
  const showStats = !hasError && (state.processedCount !== undefined || state.remaining);
  const currentAction = currentStep?.detail?.replace(/^当前批次[:：]\s*/, '') || state.title || currentStep?.label;
  const showHeader = !embedded || floating;
  const normalizeTitle = (value?: string | null) => {
    if (!value) return null;
    if (/切换到整理书签/.test(value)) return '正在切换到整理书签...';
    if (/检测失效链接/.test(value)) return '正在检测失效链接';
    if (/检测重复书签/.test(value)) return '正在检测重复书签';
    if (/分批分析书签|分析\s*\d+\s*个书签|分析书签/.test(value)) return '正在分析书签';
    if (/写入整理建议/.test(value)) return '正在写入整理建议';
    if (/整理建议已生成/.test(value)) return '整理建议已生成';
    return value;
  };
  const headerTitle = hasError
    ? /超时|响应时间过长/.test(state.error ?? '')
      ? '分析超时'
      : '整理失败'
    : normalizeTitle(state.currentStepLabel)
      || normalizeTitle(currentStep?.label)
      || normalizeTitle(currentAction)
      || '正在执行任务';
  const processedLabel = state.processedCount !== undefined && state.totalCount !== undefined
    ? `已处理 ${state.processedCount}/${state.totalCount} 项`
    : state.trailingLabel ?? '准备中...';
  const remainingLabel = state.remaining ? `预计 ${state.remaining.replace(/^约\s*/, '')}剩余` : null;
  const topLabel = state.indeterminate ? (state.trailingLabel ?? null) : null;
  const inlineLeadingLabel = !state.indeterminate && state.trailingLabel ? state.trailingLabel : topLabel;
  const detailTitle = !hasError
    ? [state.title, currentAction]
      .find((value) => value && normalizeTitle(value) !== headerTitle)
    : null;
  const visibleDetailTitle = detailTitle && detailTitle !== headerTitle ? detailTitle : null;
  const visibleLogs = state.logs
    .filter((log) => log !== currentAction && log !== state.currentStepLabel && log !== state.trailingLabel && log !== state.title)
    .slice(-1);
  const showActionRow = !floating && ((hasError && onRetry) || onCancel);

  return (
    <div className={cn(
      floating ? 'bg-transparent p-0 shadow-none' : 'rounded-2xl border border-border/70 bg-card p-3 shadow-none',
      className
    )}>
      {showHeader ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <div className="text-sm font-semibold text-foreground">{headerTitle}</div>
          </div>
          <div
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap',
              hasError ? 'bg-red-50 text-red-600' : 'bg-primary/10 text-primary'
            )}
          >
            {hasError ? '已中断' : '运行中'}
          </div>
        </div>
      ) : null}

      {hasError && state.error ? (
        <div className={cn('text-xs text-red-700', embedded ? '' : 'mt-3')}>
          <div className="font-medium leading-5">{state.error}</div>
        </div>
        ) : (
        <>
          <div className={cn(embedded ? '' : 'mt-3')}>
            {visibleDetailTitle || showStats ? (
              <div className="mb-3 flex min-h-[32px] items-start justify-between gap-3">
                {visibleDetailTitle ? <div className="min-w-0 text-[15px] font-semibold leading-6 text-foreground">{visibleDetailTitle}</div> : <div />}
                {showStats ? <div className="shrink-0 text-xs font-medium leading-6 text-muted-foreground">{processedLabel}</div> : null}
              </div>
            ) : (
              <div className="mb-3 min-h-[32px]" />
            )}
            <div className={cn('flex min-h-[24px] items-center gap-3 text-xs text-muted-foreground', inlineLeadingLabel ? 'justify-between' : 'justify-end')}>
              {inlineLeadingLabel ? <span>{inlineLeadingLabel}</span> : null}
              {remainingLabel ? <span>{remainingLabel}</span> : (state.indeterminate ? null : <span>{state.percent ?? 0}%</span>)}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted/90">
              {state.indeterminate ? (
                <div className="progress-flow-indeterminate h-full w-1/3 rounded-full bg-primary" />
              ) : (
                <div
                  className="progress-flow-bar h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, state.percent ?? 0))}%` }}
                />
              )}
            </div>
            {!visibleLogs.length ? (
              <div className="mt-4 min-h-[32px] border-t border-transparent pt-3" />
            ) : null}
          </div>

          {visibleLogs.length > 0 ? (
            <div className="mt-4 min-h-[32px] space-y-1.5 border-t border-border/50 pt-3">
              {visibleLogs.map((log, index) => (
                <div
                  key={`${index}-${log}`}
                  className={cn(
                    'text-xs leading-5',
                    index === visibleLogs.length - 1 ? 'font-semibold text-primary' : 'text-muted-foreground'
                  )}
                >
                  {log}
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}

      {showActionRow ? (
        <div className="mt-3 flex justify-end gap-2 border-t border-border/70 pt-3">
          {hasError && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
            >
              重试
            </button>
          ) : null}
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted"
            >
              取消整理
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
