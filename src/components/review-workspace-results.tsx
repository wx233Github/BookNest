import { ArrowLeft, CircleCheckBig, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TaskResultsState } from '@/core/types/task-results';
import type { DashboardData } from '@/lib/dashboard-types';
import { reviewLayoutMeta } from '@/lib/app-config';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';
import { extensionApi } from '@/lib/extension';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { BrokenLinksResultsSection, DuplicateBookmarksResultsSection } from '@/components/task-results-panel';
import { Files } from 'lucide-react';
import { ReviewProgressCard, type ReviewProgressState } from '@/components/review-progress-card';
import { ReviewRuntimeCompactCard } from '@/components/review-runtime-compact-card';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';
import { ReviewSuggestionList } from '@/components/review-suggestion-list';
import { cn } from '@/lib/utils';

const summarizeSuggestionCounts = (suggestions: DashboardData['suggestions']) => ({
  rename: suggestions.filter((suggestion) => suggestion.type === 'rename').length,
  move: suggestions.filter((suggestion) => suggestion.type === 'move').length,
  delete: suggestions.filter((suggestion) => suggestion.type === 'delete').length,
  createFolder: suggestions.filter((suggestion) => suggestion.type === 'create_folder').length,
});

export function ReviewWorkspaceResults({
  workflow,
  suggestions,
  taskResults,
  loading,
  generateProgress,
  transitionProgress,
  onCancelWorkspaceTasks,
  onGenerateSuggestions,
  onRerunSuggestions,
  onCancelGenerateSuggestions,
  onApplySuggestions,
  onApplyTaskResults,
  onRefreshResults,
  onBackToSelection,
  selectedScopeIds: _selectedScopeIds,
  scopeGroups,
}: {
  workflow: DashboardData['reviewWorkflow'];
  suggestions: DashboardData['suggestions'];
  taskResults: TaskResultsState;
  loading: string | null;
  generateProgress: ReviewProgressState | null;
  transitionProgress?: ReviewProgressState | null;
  onCancelWorkspaceTasks?: () => void;
  onGenerateSuggestions: () => void;
  onRerunSuggestions: () => void;
  onCancelGenerateSuggestions: () => void;
  onApplySuggestions: (options: { backupBeforeApply: boolean }) => void;
  onApplyTaskResults?: (options: { backupBeforeApply: boolean }) => void;
  onRefreshResults: () => Promise<void>;
  onBackToSelection?: () => void;
  selectedScopeIds: string[];
  scopeGroups: ReviewScopeGroup[];
}) {
  const hasWorkflowContent = workflow.stage !== 'idle';
  const contentRef = useRef<HTMLDivElement | null>(null);
  const progressCardRef = useRef<HTMLDivElement | null>(null);
  const duplicateGroups = Array.isArray(taskResults.duplicateBookmarks?.items) ? taskResults.duplicateBookmarks.items : [];
  const [backupBeforeApply, setBackupBeforeApply] = useState(true);
  const duplicateSelectionValid = duplicateGroups.every((group) => (Array.isArray(group.items) ? group.items : []).filter((item) => item.selected).length === 1);
  const canGenerateSuggestions = hasWorkflowContent && duplicateSelectionValid;
  const hasSuggestionsReady = workflow.stage === 'suggestions_ready';
  const selectedSuggestions = suggestions.filter((suggestion) => suggestion.selected);
  const canApplySuggestions = selectedSuggestions.length > 0 && !selectedSuggestions.some(
    (suggestion) => suggestion.type === 'move'
      && !(suggestion.manualTargetParentId
        || suggestion.newParentId
        || (suggestion.draftParentId && suggestion.draftFolderName && suggestion.draftFolderPath))
  );
  const progressError = generateProgress?.error ?? null;
  const showFailureState = Boolean(progressError);
  const isGenerateRuntime = loading === 'generateSuggestions' || showFailureState;
  const shouldShowGenerateProgress = Boolean(generateProgress) && !showFailureState && loading === 'generateSuggestions';
  const shouldShowTransitionProgress = Boolean(transitionProgress)
    && (loading === 'runReviewWorkspaceTasks' || loading === 'confirmReviewIssues');
  const shouldShowFloatingProgress = shouldShowGenerateProgress || shouldShowTransitionProgress || (showFailureState && isGenerateRuntime);
  const showSuggestionResultState = hasSuggestionsReady && suggestions.length > 0 && !shouldShowGenerateProgress;
  const showEmptyResultState = hasSuggestionsReady && suggestions.length === 0 && !showFailureState;
  const shouldShowGenerateAction = !showFailureState && !hasSuggestionsReady;
  const hasOnlyZeroResults = !hasWorkflowContent
    && !showSuggestionResultState
    && !shouldShowGenerateProgress
    && !shouldShowTransitionProgress
    && !showFailureState
    && Boolean(taskResults.brokenLinks || taskResults.duplicateBookmarks)
    && (taskResults.brokenLinks?.flagged ?? 0) === 0
    && (taskResults.duplicateBookmarks?.groups ?? 0) === 0;
  const showTaskResultApplyAction = !hasWorkflowContent
    && !hasOnlyZeroResults
    && !showSuggestionResultState
    && !shouldShowGenerateProgress
    && !shouldShowTransitionProgress
    && !showFailureState
    && Boolean(taskResults.brokenLinks || taskResults.duplicateBookmarks);
  const suggestionCounts = summarizeSuggestionCounts(suggestions);
  const resultLogs = generateProgress?.logs ?? [];
  const completedCandidateCount = generateProgress?.totalCount ?? suggestions.length;
  const completedAnalyzeCount = generateProgress?.processedCount ?? suggestions.length;
  const sections = useMemo(
    () => [
      { id: 'broken-links', label: '失效链接', hasContent: Boolean(taskResults.brokenLinks) },
      { id: 'duplicate-bookmarks', label: '重复书签', hasContent: Boolean(taskResults.duplicateBookmarks) },
      { id: 'organize-bookmarks', label: '整理书签', hasContent: hasWorkflowContent },
    ],
    [hasWorkflowContent, taskResults.brokenLinks, taskResults.duplicateBookmarks]
  );
  const visibleSections = sections.filter((section) => section.hasContent);
  const singleResultMode = !showSuggestionResultState && visibleSections.length === 1;
  const runningActionLabel = showFailureState ? '重新整理' : shouldShowTransitionProgress ? '取消执行' : '取消整理';
  const runningActionHandler = showFailureState ? onRerunSuggestions : shouldShowTransitionProgress ? onCancelWorkspaceTasks : onCancelGenerateSuggestions;
  const floatingProgressState = shouldShowTransitionProgress
    ? transitionProgress
    : showFailureState
      ? generateProgress
      : shouldShowGenerateProgress
        ? generateProgress
        : null;
  const compactRuntimeCard: ReviewRuntimeCardState | null = showFailureState
    ? null
    : shouldShowTransitionProgress
      ? transitionProgress?.runtimeCard ?? null
      : shouldShowGenerateProgress && generateProgress
        ? generateProgress.runtimeCard ?? null
      : null;

  const handleBrokenLinkSelections = async (selectedIds: string[]) => {
    try {
      await extensionApi.updateBrokenLinkSelections(selectedIds);
      await onRefreshResults();
    } finally {
      // noop
    }
  };

  const handleDuplicateSelections = async (selectedIds: string[]) => {
    try {
      await extensionApi.updateDuplicateBookmarkSelections(selectedIds);
      await onRefreshResults();
    } finally {
      // noop
    }
  };

  const handleSuggestionToggle = async (suggestionId: string, selected: boolean) => {
    try {
      await extensionApi.updateSuggestionSelection(suggestionId, selected);
      await onRefreshResults();
    } finally {
      // noop
    }
  };

  const handleSuggestionGroupToggle = async (suggestionIds: string[], selected: boolean) => {
    try {
      await extensionApi.updateSuggestionSelections(suggestionIds, selected);
      await onRefreshResults();
    } finally {
      // noop
    }
  };

  const handleSuggestionTargetFolder = async (suggestionId: string, payload: { parentId: string; parentTitle: string }) => {
    try {
      await extensionApi.updateSuggestionTargetFolder(suggestionId, payload);
      await onRefreshResults();
    } finally {
      // noop
    }
  };

  useEffect(() => {
    if (shouldShowGenerateProgress && progressCardRef.current && contentRef.current) {
      const container = contentRef.current;
      const card = progressCardRef.current;
      const top = Math.max(0, card.offsetTop - 12);
      container.scrollTo({ top, behavior: 'smooth' });
    }
  }, [shouldShowGenerateProgress]);

  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-2', singleResultMode ? 'pb-0' : 'pb-1')}>
      <Card className="flex min-h-0 flex-1 flex-col rounded-2xl border border-border shadow-sm bg-card">
        <CardContent className={cn(
          'relative flex min-h-0 flex-1 flex-col',
          singleResultMode ? 'p-2.5 sm:p-3' : 'gap-2 p-2.5 sm:p-3'
        )}>
          <div ref={contentRef} className={cn('min-h-0 flex-1 overflow-y-auto', singleResultMode ? 'pr-0' : 'pr-1')}>
            <div className={cn('space-y-3', hasOnlyZeroResults ? 'pb-16' : showSuggestionResultState ? 'pb-28' : showTaskResultApplyAction ? 'pb-16' : shouldShowFloatingProgress ? 'pb-[12.5rem]' : 'pb-2')}>
              {hasOnlyZeroResults || shouldShowTransitionProgress ? (
                <section className="space-y-4 rounded-xl border border-border/45 px-3 py-3">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-foreground">
                      <CircleCheckBig className="h-5 w-5 text-emerald-500" />
                      <div className="text-lg font-semibold leading-7">检查完成</div>
                    </div>
                    <div className="text-sm leading-6 text-muted-foreground">当前范围未发现需要处理的问题。</div>
                    <div className="space-y-2 text-sm text-foreground/90">
                      <div className="flex items-center justify-between gap-3 border-b border-border/30 pb-2">
                        <span>失效链接</span>
                        <span className="text-muted-foreground">0 条</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>重复书签</span>
                        <span className="text-muted-foreground">0 组 / 0 项</span>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <>
              {taskResults.brokenLinks ? (
                <section id="broken-links" className="scroll-mt-16 space-y-3">
                  <BrokenLinksResultsSection
                    result={taskResults.brokenLinks}
                    embedded
                    compact
                    onSelectionChange={handleBrokenLinkSelections}
                  />
                </section>
              ) : null}

              {taskResults.duplicateBookmarks ? (
                <section id="duplicate-bookmarks" className="scroll-mt-16 space-y-3">
                  <DuplicateBookmarksResultsSection
                    result={taskResults.duplicateBookmarks}
                    embedded
                    compact
                    onSelectionChange={handleDuplicateSelections}
                  />
                </section>
              ) : null}

              {hasWorkflowContent ? (
                <section id="organize-bookmarks" className="scroll-mt-16 space-y-3">
                  <div className="flex items-center justify-between gap-3 border-b border-border/35 pb-1">
                    <div className="flex w-full items-center gap-2 text-left sm:w-auto">
                      <Files className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1 text-left">
                        <div className="text-base font-semibold leading-6 text-foreground">整理书签</div>
                      </div>
                    </div>
                  </div>

                  {shouldShowGenerateAction && loading !== 'generateSuggestions' ? (
                      <div className="rounded-xl bg-card p-2.5">
                      <Button
                        className="h-8 w-full rounded-lg px-3 text-sm font-semibold sm:min-w-[140px] sm:w-auto"
                        onClick={onGenerateSuggestions}
                        disabled={Boolean(loading) || !canGenerateSuggestions || hasSuggestionsReady}
                      >
                        <Sparkles className="h-4 w-4" /> {reviewLayoutMeta.generateButtonLabel}
                      </Button>
                    </div>
                  ) : null}

                  {showEmptyResultState && !shouldShowGenerateProgress ? (
                     <div className="rounded-2xl border border-border/80 bg-card p-3">
                       <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100/80 text-emerald-600">
                            <span className="text-[28px] font-semibold">✓</span>
                          </div>
                        </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-left">
                        <div>
                          <div className="text-[11px] uppercase tracking-[0.04em] text-muted-foreground">候选</div>
                          <div className="mt-1 text-sm font-semibold text-foreground">{completedCandidateCount} 个</div>
                        </div>
                        <div>
                          <div className="text-[11px] uppercase tracking-[0.04em] text-muted-foreground">已分析</div>
                          <div className="mt-1 text-sm font-semibold text-foreground">{completedAnalyzeCount} 个</div>
                        </div>
                        <div>
                          <div className="text-[11px] uppercase tracking-[0.04em] text-muted-foreground">结果</div>
                          <div className="mt-1 text-sm font-semibold text-foreground">0 条建议</div>
                        </div>
                      </div>

                      {resultLogs.length > 0 ? (
                        <div className="mt-3 space-y-1.5">
                          {resultLogs.map((log, index) => (
                            <div key={index} className={cn('text-xs leading-5', index === resultLogs.length - 1 ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                              {log}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {showSuggestionResultState ? (
                      <div className="overflow-hidden rounded-2xl bg-card shadow-none">
                        <div>
                          <div className="grid grid-cols-4 gap-px border-b border-border/70 bg-border/70 text-left">
                            <div>
                              <div className="bg-card px-2 py-1.5 text-center">
                                <div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.rename}</div>
                                <div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">重命名</div>
                              </div>
                            </div>
                            <div>
                              <div className="bg-card px-2 py-1.5 text-center">
                                <div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.move}</div>
                                <div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">移动</div>
                              </div>
                            </div>
                            <div>
                              <div className="bg-card px-2 py-1.5 text-center">
                                <div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.delete}</div>
                                <div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">删除</div>
                              </div>
                            </div>
                            <div>
                              <div className="bg-card px-2 py-1.5 text-center">
                                <div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.createFolder}</div>
                                <div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">新建目录</div>
                              </div>
                            </div>
                          </div>

                        </div>

                       <div>
                          <ReviewSuggestionList
                            suggestions={suggestions}
                            scopeGroups={scopeGroups}
                            onToggle={handleSuggestionToggle}
                            onToggleGroup={handleSuggestionGroupToggle}
                            onTargetFolderChange={handleSuggestionTargetFolder}
                          />
                       </div>
                     </div>
                   ) : null}
                </section>
              ) : null}
                </>
              )}

            </div>
          </div>

          {showSuggestionResultState || showTaskResultApplyAction || hasOnlyZeroResults || shouldShowFloatingProgress ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
              <div className="mx-auto max-w-[620px] border-t border-border/75 bg-card px-3 pt-3 pb-2 shadow-[0_-4px_14px_rgba(15,23,42,0.04)]">
                {shouldShowFloatingProgress ? (
                  <div className="pointer-events-auto space-y-3">
                    {floatingProgressState ? (
                      <div ref={progressCardRef}>
                        {compactRuntimeCard ? (
                          <ReviewRuntimeCompactCard
                            state={compactRuntimeCard}
                          />
                        ) : (
                          <ReviewProgressCard
                            floating
                            state={floatingProgressState}
                          />
                        )}
                      </div>
                    ) : null}
                    <Button
                      variant="default"
                      className="h-10 w-full rounded-xl px-4 text-sm font-semibold"
                      onClick={runningActionHandler}
                    >
                      {runningActionLabel}
                    </Button>
                  </div>
                ) : showSuggestionResultState ? (
                  <div className="pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                    <div className="flex min-w-0 items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
                      <Switch checked={backupBeforeApply} onCheckedChange={setBackupBeforeApply} />
                      <span className="truncate">自动备份</span>
                    </div>
                    <Button variant="outline" className="h-9 rounded-xl px-3 text-xs" onClick={onRerunSuggestions} disabled={Boolean(loading)}>
                      重新整理
                    </Button>
                    <Button className="h-9 rounded-xl px-4 text-xs" onClick={() => onApplySuggestions({ backupBeforeApply })} disabled={Boolean(loading) || !canApplySuggestions}>
                      应用
                    </Button>
                  </div>
                ) : showTaskResultApplyAction ? (
                  <div className="pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <div className="flex min-w-0 items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
                      <Switch checked={backupBeforeApply} onCheckedChange={setBackupBeforeApply} />
                      <span className="truncate">自动备份</span>
                    </div>
                    <Button className="h-9 rounded-xl px-4 text-xs" onClick={() => onApplyTaskResults?.({ backupBeforeApply })} disabled={Boolean(loading)}>
                      应用
                    </Button>
                  </div>
                ) : (
                  <div className="pointer-events-auto">
                    <Button className="h-9 w-full rounded-xl px-4 text-sm font-semibold" onClick={onBackToSelection}>
                      <ArrowLeft className="h-4 w-4" /> 返回选择
                    </Button>
                  </div>
                )}
            </div>
          </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
