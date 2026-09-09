import { ChevronRight, Files, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DashboardData } from '@/lib/dashboard-types';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';
import { extensionApi } from '@/lib/extension';
import { reviewLayoutMeta } from '@/lib/app-config';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ReviewProgressCard, type ReviewProgressState } from '@/components/review-progress-card';
import { ReviewSuggestionList } from '@/components/review-suggestion-list';
import { cn } from '@/lib/utils';

const summarizeSuggestionCounts = (suggestions: DashboardData['suggestions']) => ({
  rename: suggestions.filter((suggestion) => suggestion.type === 'rename').length,
  move: suggestions.filter((suggestion) => suggestion.type === 'move').length,
  delete: suggestions.filter((suggestion) => suggestion.type === 'delete').length,
  createFolder: suggestions.filter((suggestion) => suggestion.type === 'create_folder').length,
});

const describeSelectedScopes = (scopeGroups: ReviewScopeGroup[], selectedScopeIds: string[]) => {
  const selected = scopeGroups
    .flatMap((group) => group.options)
    .filter((option) => selectedScopeIds.includes(option.id));

  if (selected.length === 0) {
    return { label: '未选择范围', count: 0 };
  }

  const count = selected.reduce((total, option) => total + option.count, 0);
  const label = selected.length === 1
    ? selected[0].path ?? selected[0].title
    : `${selected[0].path ?? selected[0].title} 等 ${selected.length} 个范围`;

  return { label, count };
};

export function ReviewOrganizeWorkspace({
  workflow,
  suggestions,
  loading,
  generateProgress,
  selectedScopeIds,
  scopeGroups,
  onChangeScope,
  onGenerateSuggestions,
  onRerunSuggestions,
  onCancelGenerateSuggestions,
  onApplySuggestions,
  onRefreshResults,
  showTitle = true,
}: {
  workflow: DashboardData['reviewWorkflow'];
  suggestions: DashboardData['suggestions'];
  loading: string | null;
  generateProgress: ReviewProgressState | null;
  selectedScopeIds: string[];
  scopeGroups: ReviewScopeGroup[];
  onChangeScope: () => void;
  onGenerateSuggestions: () => void;
  onRerunSuggestions: () => void;
  onCancelGenerateSuggestions: () => void;
  onApplySuggestions: (options: { backupBeforeApply: boolean }) => void;
  onRefreshResults: () => Promise<void>;
  showTitle?: boolean;
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const progressCardRef = useRef<HTMLDivElement | null>(null);
  const [selectionSaving, setSelectionSaving] = useState<string | null>(null);
  const [backupBeforeApply, setBackupBeforeApply] = useState(true);
  const selectedSuggestions = suggestions.filter((suggestion) => suggestion.selected);
  const canApplySuggestions = selectedSuggestions.length > 0 && !selectedSuggestions.some(
    (suggestion) => suggestion.type === 'move'
      && !(suggestion.manualTargetParentId
        || suggestion.newParentId
        || (suggestion.draftParentId && suggestion.draftFolderName && suggestion.draftFolderPath))
  );
  const progressError = generateProgress?.error ?? null;
  const showFailureState = Boolean(progressError);
  const shouldShowGenerateProgress = Boolean(generateProgress) && !showFailureState && loading === 'generateSuggestions';
  const hasSuggestionsReady = workflow.stage === 'suggestions_ready';
  const showSuggestionResultState = hasSuggestionsReady && suggestions.length > 0 && !shouldShowGenerateProgress;
  const showEmptyResultState = hasSuggestionsReady && suggestions.length === 0 && !showFailureState;
  const showGenerateAction = !showFailureState && !hasSuggestionsReady && !shouldShowGenerateProgress;
  const hasBottomActionBar = showSuggestionResultState;
  const hideScopeControls = shouldShowGenerateProgress;
  const suggestionCounts = summarizeSuggestionCounts(suggestions);
  const scopeSummary = describeSelectedScopes(scopeGroups, selectedScopeIds);
  const resultLogs = generateProgress?.logs ?? [];
  const completedCandidateCount = generateProgress?.totalCount ?? suggestions.length;
  const completedAnalyzeCount = generateProgress?.processedCount ?? suggestions.length;
  const transitionHint = shouldShowGenerateProgress && resultLogs[0]?.includes('已直接进入整理书签') ? resultLogs[0] : null;

  const handleSuggestionToggle = async (suggestionId: string, selected: boolean) => {
    setSelectionSaving(`suggestion-${suggestionId}`);
    try {
      await extensionApi.updateSuggestionSelection(suggestionId, selected);
      await onRefreshResults();
    } finally {
      setSelectionSaving(null);
    }
  };

  const handleSuggestionGroupToggle = async (suggestionIds: string[], selected: boolean) => {
    setSelectionSaving(`suggestion-group-${suggestionIds.join(',')}`);
    try {
      await extensionApi.updateSuggestionSelections(suggestionIds, selected);
      await onRefreshResults();
    } finally {
      setSelectionSaving(null);
    }
  };

  const handleSuggestionTargetFolder = async (suggestionId: string, payload: { parentId: string; parentTitle: string }) => {
    setSelectionSaving(`suggestion-target-${suggestionId}`);
    try {
      await extensionApi.updateSuggestionTargetFolder(suggestionId, payload);
      await onRefreshResults();
    } finally {
      setSelectionSaving(null);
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
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div ref={contentRef} className={cn('min-h-0 flex-1 overflow-y-auto', hasBottomActionBar ? 'pb-20' : 'pb-4')}>
        <div className="space-y-2 px-2.5 py-2.5 sm:px-3">
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/15 bg-primary/10 text-primary">
                <Files className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                {showTitle ? <div className="text-[17px] font-semibold leading-6 text-foreground">整理书签</div> : null}
                {!hideScopeControls ? (
                  <div className={cn('text-xs leading-5 text-muted-foreground', showTitle ? 'mt-1' : 'mt-0.5')}>
                    当前范围：<span className="font-medium text-foreground">{scopeSummary.label}</span>
                    {scopeSummary.count > 0 ? <span> · {scopeSummary.count} 个书签</span> : null}
                  </div>
                ) : null}
              </div>
            </div>
            {!hideScopeControls ? (
              <button type="button" className="shrink-0 text-xs font-semibold text-primary" onClick={onChangeScope} disabled={Boolean(loading)}>
                重选书签
              </button>
            ) : null}
          </header>

          {showGenerateAction ? (
            <div className="rounded-2xl border border-border/80 bg-card p-3">
              <div className="text-sm font-semibold text-foreground">生成整理建议</div>
              <div className="mt-1 text-xs leading-5 text-muted-foreground">根据当前范围生成重命名、移动、删除和新建目录建议。</div>
              <Button
                className="mt-3 h-9 w-full rounded-xl text-sm font-semibold"
                onClick={onGenerateSuggestions}
                disabled={Boolean(loading) || Boolean(selectionSaving) || selectedScopeIds.length === 0}
              >
                <Sparkles className="h-4 w-4" /> {reviewLayoutMeta.generateButtonLabel}
              </Button>
            </div>
          ) : null}

          {shouldShowGenerateProgress && generateProgress ? (
            <div ref={progressCardRef}>
              {transitionHint ? (
                <div className="mb-2 rounded-xl border border-primary/15 bg-primary/5 px-3 py-2 text-xs leading-5 text-primary">
                  {transitionHint}
                </div>
              ) : null}
              <ReviewProgressCard
                embedded
                state={generateProgress}
                onCancel={onCancelGenerateSuggestions}
                onRetry={onRerunSuggestions}
              />
            </div>
          ) : null}

          {showFailureState ? (
            <div className="rounded-2xl border border-red-200/90 bg-card p-3">
              <div className="text-sm font-semibold text-red-700">整理任务未完成</div>
              <div className="mt-2 space-y-1.5">
                {resultLogs.map((log, index) => (
                  <div key={index} className="text-xs leading-5 text-red-700/75">{log}</div>
                ))}
                <div className="text-xs font-semibold leading-5 text-red-700">{progressError}</div>
              </div>
              <Button className="mt-3 h-9 rounded-xl px-4 text-xs" onClick={onRerunSuggestions} disabled={Boolean(loading) || Boolean(selectionSaving)}>
                重试整理
              </Button>
            </div>
          ) : null}

          {showEmptyResultState ? (
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-none">
              <div className="grid grid-cols-3 gap-px border-b border-border/70 bg-border/70">
                <div className="bg-card p-2 text-center"><div className="text-sm font-semibold">{completedCandidateCount}</div><div className="mt-0.5 text-[11px] text-muted-foreground">候选</div></div>
                <div className="bg-card p-2 text-center"><div className="text-sm font-semibold">{completedAnalyzeCount}</div><div className="mt-0.5 text-[11px] text-muted-foreground">已分析</div></div>
                <div className="bg-card p-2 text-center"><div className="text-sm font-semibold">0</div><div className="mt-0.5 text-[11px] text-muted-foreground">建议</div></div>
              </div>
              <div className="p-4 text-sm font-semibold text-foreground">当前范围没有需要整理的建议。</div>
              {resultLogs.length > 0 ? (
                <details className="group border-t border-border/70 bg-card">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between px-3 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
                    <span>生成记录</span>
                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="space-y-1.5 px-3 pb-3">
                    {resultLogs.map((log, index) => <div key={index} className="text-xs leading-5 text-muted-foreground">{log}</div>)}
                  </div>
                </details>
              ) : null}
            </div>
          ) : null}

          {showSuggestionResultState ? (
            <div className="overflow-hidden rounded-2xl bg-card shadow-none">
              <div className="grid grid-cols-4 gap-px border-b border-border/70 bg-border/70 text-left">
                <div className="bg-card px-2 py-1.5 text-center"><div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.rename}</div><div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">重命名</div></div>
                <div className="bg-card px-2 py-1.5 text-center"><div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.move}</div><div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">移动</div></div>
                <div className="bg-card px-2 py-1.5 text-center"><div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.delete}</div><div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">删除</div></div>
                <div className="bg-card px-2 py-1.5 text-center"><div className="text-[15px] font-semibold leading-5 text-foreground">{suggestionCounts.createFolder}</div><div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">新建目录</div></div>
              </div>
              <ReviewSuggestionList
                suggestions={suggestions}
                scopeGroups={scopeGroups}
                onToggle={handleSuggestionToggle}
                onToggleGroup={handleSuggestionGroupToggle}
                onTargetFolderChange={handleSuggestionTargetFolder}
              />
            </div>
          ) : null}
        </div>
      </div>

      {showSuggestionResultState ? (
        <div className="border-t border-border/75 bg-card px-3 py-2 shadow-none">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
            <div className="flex min-w-0 items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
              <Switch checked={backupBeforeApply} onCheckedChange={setBackupBeforeApply} />
              <span className="truncate">自动备份</span>
            </div>
            <Button variant="outline" className="h-9 rounded-xl px-3 text-xs" onClick={onRerunSuggestions} disabled={Boolean(loading) || Boolean(selectionSaving)}>
              重新整理
            </Button>
            <Button className="h-9 rounded-xl px-4 text-xs" onClick={() => onApplySuggestions({ backupBeforeApply })} disabled={Boolean(loading) || Boolean(selectionSaving) || !canApplySuggestions}>
              应用
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
