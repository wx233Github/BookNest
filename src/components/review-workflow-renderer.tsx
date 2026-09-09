import { AlertCircle, ArrowRight, BrainCircuit, CheckCircle2, History, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { cn, formatRelative } from '@/lib/utils';
import { reviewLayoutMeta, reviewPreviewModeLabels, reviewPreviewStatusText, reviewStageCardMeta, reviewWorkflowSteps } from '@/lib/app-config';
import type { DashboardData } from '@/lib/dashboard-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type StageCard = ReturnType<typeof import('@/lib/view-models').getReviewStageCards>[number];
type TimelineItem = ReturnType<typeof import('@/lib/view-models').getReviewTimelineItems>[number];
type WorkflowState = ReturnType<typeof import('@/lib/view-models').getReviewStageState>;

export function ReviewWorkflowRenderer({
  workflow,
  workflowState,
  stageCards,
  timelineItems,
  suggestions,
  loading,
  onGenerateSuggestions,
  onResetWorkflow,
  onOpenHistory,
}: {
  workflow: DashboardData['reviewWorkflow'];
  workflowState: WorkflowState;
  stageCards: ReadonlyArray<StageCard>;
  timelineItems: ReadonlyArray<TimelineItem>;
  suggestions: DashboardData['suggestions'];
  loading: string | null;
  onGenerateSuggestions: () => void;
  onResetWorkflow: () => void;
  onOpenHistory: () => void;
}) {
  const { currentStage, workflowSummary, canGenerateSuggestions, completedCount } = workflowState;
  const isBusy = Boolean(loading);
  const isLoading = (key: string) => loading === key;
  const getStageLoadingKey = (key: string) =>
    key === 'folder_review'
      ? 'startFolderReview'
      : key === 'global_dedupe'
        ? 'startGlobalReview'
        : 'generateSuggestions';

  return (
    <div className="grid grid-cols-[1fr_320px] gap-6">
      <div className="space-y-6">
        <Card className="overflow-hidden rounded-xl">
          <CardHeader className="border-b border-border bg-muted/40 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <BrainCircuit className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">{reviewLayoutMeta.overviewTitle}</CardTitle>
                <CardDescription className="mt-0.5 font-medium text-muted-foreground">
                  {reviewLayoutMeta.overviewDescription}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-5">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant={workflowSummary.badgeVariant}>{workflowSummary.badge}</Badge>
                  {currentStage ? (
                    <span className="text-xs font-medium text-muted-foreground">
                      {reviewLayoutMeta.currentStagePrefix}
                      {currentStage.label}
                    </span>
                  ) : null}
                </div>
                <div className="text-base font-semibold text-card-foreground">{workflowSummary.title}</div>
                <div className="text-sm text-muted-foreground">{workflowSummary.description}</div>
              </div>
              <div className="rounded-lg bg-muted px-3 py-2 text-right">
                <div className="text-xs font-medium text-muted-foreground">{reviewLayoutMeta.completedStagesLabel}</div>
                <div className="text-lg font-semibold text-foreground">
                  {completedCount} / {reviewWorkflowSteps.length}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" className="h-10 rounded-lg px-4 text-sm font-semibold" onClick={onResetWorkflow} disabled={isBusy}>
                {isLoading('resetWorkflow') ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} {reviewLayoutMeta.resetButtonLabel}
              </Button>
              <Button className="h-10 rounded-lg px-5 text-sm font-semibold" onClick={onGenerateSuggestions} disabled={isBusy || !canGenerateSuggestions}>
                {isLoading('generateSuggestions') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {reviewLayoutMeta.generateButtonLabel}
              </Button>
            </div>

            <div className={reviewStageCardMeta.columnsClassName}>
              {stageCards.map((card) => {
                const Icon = card.icon;
                const stageLoadingKey = getStageLoadingKey(card.key);
                const stageLoading = isLoading(stageLoadingKey);

                return (
                  <div key={card.key} className={card.cardClassName}>
                    <div className="mb-3 flex items-center justify-between">
                      <div className={reviewStageCardMeta.iconWrapClassName}>
                        <Icon className={cn('h-4 w-4', card.iconClassName)} />
                      </div>
                      <Badge variant={card.done ? 'success' : card.current ? 'info' : 'default'}>{card.badgeLabel}</Badge>
                    </div>
                    <div className={reviewStageCardMeta.titleClassName}>{card.title}</div>
                    <div className={reviewStageCardMeta.descriptionClassName}>{card.description}</div>
                    <div className={reviewStageCardMeta.helperClassName}>{card.helper}</div>
                    <div className={reviewStageCardMeta.hintClassName}>{card.hint}</div>
                    <Button
                      className={reviewStageCardMeta.buttonClassName}
                      variant={card.buttonVariant}
                      onClick={card.onAction}
                      aria-disabled={card.done || !card.current || isBusy}
                      disabled={card.done || !card.current || isBusy}
                      title={card.buttonTitle}
                    >
                      {stageLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      {card.done ? reviewLayoutMeta.stageBadgeLabels.done : card.actionLabel}
                    </Button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-border bg-card p-4 text-card-foreground">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Sparkles className="h-5 w-5 text-primary" />
                  <div className="text-sm font-semibold">{reviewLayoutMeta.previewTitle}</div>
                </div>
                <Badge variant={workflow.stage === 'suggestions_ready' ? 'success' : workflow.stage === 'idle' ? 'default' : 'info'} className="border-none font-semibold">
                  {workflow.stage === 'suggestions_ready'
                    ? reviewLayoutMeta.previewBadge.ready
                    : workflow.stage === 'idle'
                      ? reviewLayoutMeta.previewBadge.pending
                      : reviewLayoutMeta.previewBadge.processing}
                </Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-muted-foreground">{reviewLayoutMeta.previewFields.mode}</div>
                  <div className="text-sm font-semibold text-card-foreground">{reviewPreviewModeLabels[workflow.stage]}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-muted-foreground">{reviewLayoutMeta.previewFields.status}</div>
                  <div className="text-sm font-semibold text-card-foreground">
                    {workflow.stage === 'suggestions_ready'
                      ? suggestions.length > 0
                        ? `${suggestions.length} 条建议待确认`
                        : '未发现需要整理的书签'
                      : currentStage
                        ? currentStage.summary
                        : reviewPreviewStatusText.pending}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-muted-foreground">{reviewLayoutMeta.previewFields.updatedAt}</div>
                  <div className="text-sm font-semibold text-card-foreground">
                    {currentStage && workflow.stages[currentStage.key] ? formatRelative(workflow.stages[currentStage.key]) : reviewLayoutMeta.previewFields.noUpdates}
                  </div>
                </div>
              </div>
            </div>

            {workflow.stage === 'suggestions_ready' && suggestions.length > 0 && (
              <div className="mt-4 rounded-xl border border-border bg-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <div className="text-sm font-semibold">AI 建议列表</div>
                  </div>
                  <Badge variant="success">{suggestions.length} 条建议</Badge>
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {suggestions.slice(0, 10).map((suggestion) => (
                    <div key={suggestion.id} className="flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-3">
                      <Badge variant="outline" className="shrink-0 text-xs">
                        {suggestion.type === 'rename' && '重命名'}
                        {suggestion.type === 'move' && '移动'}
                        {suggestion.type === 'delete' && '删除'}
                      </Badge>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-card-foreground">{suggestion.reason}</div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          置信度: {Math.round(suggestion.confidence * 100)}%
                        </div>
                      </div>
                    </div>
                  ))}
                  {suggestions.length > 10 && (
                    <div className="text-center text-xs text-muted-foreground">
                      还有 {suggestions.length - 10} 条建议...
                    </div>
                  )}
                </div>
              </div>
            )}

            {workflow.stage === 'suggestions_ready' && suggestions.length === 0 && (
              <div className="mt-4 rounded-xl border border-border bg-card p-4 text-center text-sm text-muted-foreground">
                未发现需要整理的书签
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="space-y-6">
        <Card className="rounded-xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">{reviewLayoutMeta.progressTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {timelineItems.map((item) => {
              const TimelineIcon = item.icon;

              return (
                <div key={item.key} className={cn('flex gap-4', item.muted ? 'opacity-45' : '')}>
                  <div
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                      item.done
                        ? 'bg-success text-background'
                        : item.inProgress
                          ? 'bg-primary text-primary-foreground ring-4 ring-primary/15'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {item.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : item.inProgress ? <ArrowRight className="h-3.5 w-3.5" /> : <TimelineIcon className="h-3.5 w-3.5" />}
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-foreground">{item.label}</div>
                    <div className={cn('text-xs font-medium text-muted-foreground', item.inProgress ? 'underline' : '')}>{item.text}</div>
                  </div>
                </div>
              );
            })}
          </CardContent>
          <CardFooter className="pt-2">
            <Button variant="outline" className="h-9 w-full rounded-md text-xs font-semibold shadow-none" onClick={onOpenHistory} disabled={isBusy}>
              {isLoading('openReviewHistory') ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <History className="h-3.5 w-3.5" />} {reviewLayoutMeta.historyButtonLabel}
            </Button>
          </CardFooter>
        </Card>

        <Card className="rounded-xl bg-primary text-primary-foreground">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-primary-foreground/80">
              <AlertCircle className="h-4 w-4 text-primary-foreground/70" />
              {reviewLayoutMeta.notesTitle}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs font-semibold leading-relaxed">{reviewLayoutMeta.notesBody}</p>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
