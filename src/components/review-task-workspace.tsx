import { AlertTriangle, Check, CheckSquare, Files, Play, Square } from 'lucide-react';
import type { ReviewScopeGroup, ReviewScopeLoadState, ReviewTaskSelection } from '@/lib/review-workspace-types';
import { ReviewScopePicker } from '@/components/review-scope-picker';
import { ReviewProgressCard, type ReviewProgressState } from '@/components/review-progress-card';
import { ReviewRuntimeCompactCard } from '@/components/review-runtime-compact-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';
import { cn } from '@/lib/utils';

const taskItems = [
  {
    key: 'brokenLinks' as const,
    title: '检测失效链接',
    icon: AlertTriangle,
  },
  {
    key: 'duplicateBookmarks' as const,
    title: '检测重复书签',
    icon: CheckSquare,
  },
  {
    key: 'organizeBookmarks' as const,
    title: '整理书签',
    icon: Files,
  },
] as const;

type ReviewExecutionState = {
  currentStepKey: keyof ReviewTaskSelection;
  currentStepLabel: string;
  completedSteps: number;
  totalSteps: number;
  logs?: string[];
  runtimeCard?: ReviewRuntimeCardState;
} | null;

export function ReviewTaskWorkspace({
  groups,
  selectedScopeIds,
  onScopeChange,
  scopeState,
  onRetryScopeLoad,
  tasks,
  onTasksChange,
  onSubmit,
  onCancel,
  onCancelGenerateSuggestions,
  onRerunSuggestions,
  executionState,
  generateProgress,
  loading,
}: {
  groups: ReviewScopeGroup[];
  selectedScopeIds: string[];
  onScopeChange: (next: string[]) => void;
  scopeState: ReviewScopeLoadState;
  onRetryScopeLoad: () => void;
  tasks: ReviewTaskSelection;
  onTasksChange: (next: ReviewTaskSelection) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onCancelGenerateSuggestions?: () => void;
  onRerunSuggestions?: () => void;
  executionState: ReviewExecutionState;
  generateProgress?: ReviewProgressState | null;
  loading?: boolean | string | null;
}) {
  const selectedTaskCount = Object.values(tasks).filter(Boolean).length;
  const loadingKey = typeof loading === 'string' ? loading : loading ? 'runReviewWorkspaceTasks' : null;
  const hasGenerateError = Boolean(generateProgress?.error);
  const isOrganizeRunning = loadingKey === 'generateSuggestions' || hasGenerateError;
  const isRunning = Boolean(loadingKey) || hasGenerateError;
  const canSubmit = scopeState === 'ready' && selectedScopeIds.length > 0 && selectedTaskCount > 0 && !isRunning;
  const rootIds = groups
    .map((group) => group.options.find((item) => item.type === 'root')?.id)
    .filter((value): value is string => Boolean(value));
  const allRootsSelected = rootIds.length > 0 && rootIds.every((id) => selectedScopeIds.includes(id));

  const handleToggleAll = () => {
    onScopeChange(allRootsSelected ? [] : rootIds);
  };

  const progressPercent = executionState
    ? executionState.totalSteps <= 1
      ? 100
      : Math.max(18, Math.round(((executionState.completedSteps + 1) / executionState.totalSteps) * 100))
    : 0;
  const progressTitle = executionState?.currentStepKey === 'brokenLinks'
    ? '正在检测失效链接'
    : executionState?.currentStepKey === 'duplicateBookmarks'
      ? '正在检测重复书签'
      : executionState?.currentStepKey === 'organizeBookmarks'
        ? '正在切换到整理书签...'
        : '正在执行任务';
  const progressDetailTitle = executionState?.currentStepKey === 'brokenLinks'
    ? null
    : executionState?.currentStepKey === 'duplicateBookmarks'
      ? null
      : null;
  const progressTrailingLabel = executionState?.currentStepKey === 'brokenLinks' || executionState?.currentStepKey === 'duplicateBookmarks'
    ? undefined
    : executionState?.currentStepKey === 'organizeBookmarks'
      ? undefined
      : undefined;
  const summarizeVisibleLog = (value?: string | null) => {
    if (!value) return null;
    const scannedMatch = value.match(/^已扫描\s*(\d+)\s*\/\s*(\d+)/);
    if (scannedMatch) return `当前范围 ${scannedMatch[2]} 条链接 · 已扫描 ${scannedMatch[1]} 条`;
    if (/^正在分析\s*\d+\s*个书签/.test(value)) return '本批 3 条书签 · 已处理 0/6 项';
    if (/^未发现失效链接和重复书签/.test(value)) return '本批 3 条书签 · 已处理 0/6 项';
    if (/^未发现.+已直接进入整理书签/.test(value)) return '本批 3 条书签 · 已处理 0/6 项';
    return null;
  };
  const extractTrailingLabel = (value?: string | null) => {
    if (!value) return null;
    const batchMatch = value.match(/(\d+\s*\/\s*\d+\s*批)/);
    return batchMatch ? batchMatch[1].replace(/\s+/g, '') : null;
  };
  const latestLog = executionState?.logs?.[executionState.logs.length - 1] ?? null;
  const progressSubtitle = latestLog && latestLog !== progressTitle ? latestLog : null;
  const cancelAction = isOrganizeRunning ? (onCancelGenerateSuggestions ?? onCancel) : onCancel;
  const cancelLabel = isOrganizeRunning ? '取消整理' : '取消执行';
  const progressState = generateProgress ?? (executionState
    ? {
        title: progressDetailTitle ?? progressSubtitle ?? progressTitle,
        percent: progressPercent,
        logs: executionState.logs ?? [],
        currentStepLabel: progressTitle,
        trailingLabel: progressTrailingLabel ?? undefined,
      }
    : null);
  const workspaceVisibleProgress = progressState
    ? {
        ...progressState,
        logs: progressState.logs
          .map((log) => summarizeVisibleLog(log) ?? log)
          .filter((log): log is string => Boolean(log)),
        currentStepLabel: generateProgress
          ? progressState.currentStepLabel
          : progressState.currentStepLabel,
        trailingLabel: generateProgress
          ? extractTrailingLabel(generateProgress.title) ?? undefined
          : progressState.trailingLabel ?? undefined,
      }
    : null;
  const runtimeCardState = hasGenerateError
    ? null
    : executionState?.runtimeCard
      ?? generateProgress?.runtimeCard
      ?? null;
  const actionButtonLabel = generateProgress?.error ? '重新整理' : cancelLabel;
  const actionButtonHandler = generateProgress?.error ? (onRerunSuggestions ?? onSubmit) : (isRunning ? cancelAction : onSubmit);
  const actionButtonVariant = 'default';

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 px-0 py-0 sm:px-1">
          <Card className="min-h-0 flex-1 overflow-hidden rounded-xl border-border/80 shadow-none">
            <CardContent className="flex h-full min-h-0 flex-col p-0">
              <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
                <div className="text-sm font-semibold text-foreground">选择书签</div>
                {scopeState === 'ready' && rootIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleToggleAll}
                    className="min-h-8 text-xs font-semibold text-primary transition-colors hover:text-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {allRootsSelected ? '取消全选' : '全选'}
                  </button>
                ) : null}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300/45 [&::-webkit-scrollbar-track]:bg-transparent">
                <ReviewScopePicker
                  groups={groups}
                  selectedIds={selectedScopeIds}
                  onChange={onScopeChange}
                  state={scopeState}
                  onRetry={onRetryScopeLoad}
                  variant="d"
                />
              </div>
            </CardContent>
          </Card>

          <div className="shrink-0 pb-[env(safe-area-inset-bottom)]">
            <div className="px-1 pb-1.5">
              <div className="text-sm font-semibold text-foreground">选择任务</div>
            </div>
            <div className="overflow-hidden rounded-xl border border-border/75 bg-card shadow-[0_-4px_14px_rgba(15,23,42,0.04)]">
              <div className="divide-y divide-border/55 sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {taskItems.map((task) => {
                const selected = tasks[task.key];
                const Icon = task.icon;

                return (
                  <button
                    key={task.key}
                    type="button"
                    onClick={() => onTasksChange({ ...tasks, [task.key]: !selected })}
                      disabled={isRunning}
                      className={cn(
                       'flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
                      selected
                        ? 'text-primary'
                        : 'text-foreground/92 hover:text-foreground'
                    )}
                  >
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center', selected ? 'text-primary' : 'text-muted-foreground')}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block font-semibold leading-5', selected ? 'text-primary' : 'text-inherit')}>{task.title}</span>
                    </span>
                    <span className={cn('flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[5px] border', selected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/30 bg-transparent text-transparent')}>
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
              </div>
              {(isRunning || hasGenerateError) && progressState ? (
                <div className="border-t border-border/60 px-3 pt-3">
                  {hasGenerateError ? (
                    <ReviewProgressCard
                      floating
                      state={workspaceVisibleProgress ?? progressState}
                    />
                  ) : executionState ? (
                    <ReviewRuntimeCompactCard
                      state={runtimeCardState ?? {
                        title: progressTitle,
                        statusLabel: '运行中',
                        progressLabel: null,
                        percent: progressPercent,
                        summaryText: null,
                        summaryHighlight: progressSubtitle ?? null,
                      }}
                    />
                  ) : (
                    <ReviewRuntimeCompactCard
                      state={runtimeCardState ?? {
                        title: '正在分析书签',
                        statusLabel: '运行中',
                        progressLabel: workspaceVisibleProgress?.trailingLabel ?? null,
                        percent: workspaceVisibleProgress?.percent ?? 0,
                        summaryText: null,
                        summaryHighlight: null,
                      }}
                    />
                  )}
                </div>
              ) : null}
            </div>
            <Button
              className={cn(
                'mt-3 h-10 w-full rounded-xl px-4 text-sm font-semibold transition-colors',
                isRunning ? 'bg-primary text-primary-foreground hover:bg-primary/90' : '',
                !isRunning && !canSubmit ? 'bg-primary/35 text-primary-foreground/80 hover:bg-primary/35' : ''
              )}
              variant={actionButtonVariant}
              onClick={actionButtonHandler}
              disabled={!isRunning && !canSubmit}
            >
               {(isRunning || hasGenerateError) ? (
                 <span className="flex items-center gap-2">
                   {hasGenerateError ? null : <Square className="h-3.5 w-3.5" />}
                   <span>{actionButtonLabel}</span>
                 </span>
               ) : (
                <>
                  <Play className="h-4 w-4" />
                  开始执行
                </>
              )}
            </Button>
          </div>

    </div>
  );
}
