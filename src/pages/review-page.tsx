import { ArrowLeft } from 'lucide-react';
import type { DashboardData } from '@/lib/dashboard-types';
import { ReviewTaskWorkspace } from '@/components/review-task-workspace';
import { ReviewIssueConfirmation } from '@/components/review-issue-confirmation';
import { ReviewWorkspaceResults } from '@/components/review-workspace-results';
import type { ReviewProgressState } from '@/components/review-progress-card';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';
import type { ReviewScopeGroup, ReviewScopeLoadState, ReviewTaskSelection } from '@/lib/review-workspace-types';
import type { TaskResultsState } from '@/core/types/task-results';
import { getReviewIssueGate } from '@/lib/review-workspace-flow';

type ReviewExecutionState = {
  currentStepKey: keyof ReviewTaskSelection;
  currentStepLabel: string;
  completedSteps: number;
  totalSteps: number;
  logs?: string[];
  runtimeCard?: ReviewRuntimeCardState;
} | null;

export function ReviewPage({
  onRunWorkspaceTasks,
  onCancelWorkspaceTasks,
  onGenerateSuggestions,
  onRerunSuggestions,
  onCancelGenerateSuggestions,
  onApplySuggestions,
  onApplyTaskResults,
  onConfirmReviewIssues,
  onRefreshResults,
  onBrokenLinkSelectionChange,
  onDuplicateBookmarkSelectionChange,
  scopeGroups,
  scopeState,
  selectedScopeIds,
  tasks,
  onScopeChange,
  onTasksChange,
  onRetryScopeLoad,
  onBackToSelection,
  executionState,
  generateProgress,
  workflow,
  suggestions,
  taskResults,
  loading,
}: {
  onRunWorkspaceTasks: () => void;
  onCancelWorkspaceTasks: () => void;
  onGenerateSuggestions: () => void;
  onRerunSuggestions: () => void;
  onCancelGenerateSuggestions: () => void;
  onApplySuggestions: (options: { backupBeforeApply: boolean }) => void;
  onApplyTaskResults?: (options: { backupBeforeApply: boolean }) => void;
  onConfirmReviewIssues?: () => void;
  onRefreshResults: () => Promise<void>;
  onBrokenLinkSelectionChange?: (selectedIds: string[]) => void;
  onDuplicateBookmarkSelectionChange?: (selectedIds: string[]) => void;
  scopeGroups: ReviewScopeGroup[];
  scopeState: ReviewScopeLoadState;
  selectedScopeIds: string[];
  tasks: ReviewTaskSelection;
  onScopeChange: (next: string[]) => void;
  onTasksChange: (next: ReviewTaskSelection) => void;
  onRetryScopeLoad: () => void;
  onBackToSelection: () => void;
  executionState: ReviewExecutionState;
  generateProgress: ReviewProgressState | null;
  workflow: DashboardData['reviewWorkflow'];
  suggestions: DashboardData['suggestions'];
  taskResults: TaskResultsState;
  loading: string | null;
}) {
  const hasOrganizeWorkflow = workflow.stage !== 'idle';
  const issueGate = getReviewIssueGate(taskResults, tasks);
  const hasTaskResults = Boolean(taskResults.brokenLinks || taskResults.duplicateBookmarks);
  const hasDetectedIssues = (taskResults.brokenLinks?.flagged ?? 0) > 0 || (taskResults.duplicateBookmarks?.groups ?? 0) > 0;
  const hasInlineResults = Boolean(hasTaskResults || hasOrganizeWorkflow);
  const showConfirmOrganizeTransition = loading === 'confirmReviewIssues' && executionState?.currentStepKey === 'organizeBookmarks';
  const showWorkspaceRuntime = showConfirmOrganizeTransition || loading === 'runReviewWorkspaceTasks' || loading === 'generateSuggestions' || Boolean(generateProgress?.error);
  const showInlineResultsRuntime = showWorkspaceRuntime && hasDetectedIssues;
  const showWorkspaceShell = showWorkspaceRuntime && !hasDetectedIssues;
  const showBackButton = (issueGate.needsConfirmation || (hasInlineResults && !hasOrganizeWorkflow)) && !showWorkspaceRuntime;
  const runtimeTransitionProgress = showInlineResultsRuntime && executionState && (loading === 'runReviewWorkspaceTasks' || showConfirmOrganizeTransition)
      ? {
          title: executionState.currentStepKey === 'organizeBookmarks' ? '正在切换到整理书签…' : `正在执行 ${executionState.completedSteps + 1}/${executionState.totalSteps} 项...`,
          indeterminate: executionState.currentStepKey === 'organizeBookmarks',
          logs: executionState.logs ?? [executionState.currentStepLabel],
          currentStepLabel: executionState.currentStepLabel,
          trailingLabel: executionState.currentStepKey === 'organizeBookmarks' ? '准备中' : undefined,
          runtimeCard: executionState.runtimeCard,
        }
    : null;

  return (
    <div className="h-[100dvh] overflow-hidden bg-muted font-sans text-foreground">
      <div className="mx-auto flex h-full max-w-[980px] flex-col gap-1.5 px-2.5 py-2 sm:px-4 lg:px-6">
        <header className="flex min-h-8 shrink-0 items-center justify-between gap-3">
          <div className="flex items-center">
            <div className="text-lg font-semibold leading-6 text-foreground sm:text-lg">{hasOrganizeWorkflow ? '整理书签' : '管理书签'}</div>
          </div>
          {showBackButton ? (
            <button
              type="button"
              aria-label="返回选择"
              onClick={onBackToSelection}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}
        </header>
        <div className="min-h-0 flex-1 overflow-hidden">
          {issueGate.needsConfirmation && !showConfirmOrganizeTransition ? (
            <ReviewIssueConfirmation
              taskResults={taskResults}
              loading={loading}
              onConfirm={onConfirmReviewIssues ?? (() => {})}
              confirmLabel={tasks.organizeBookmarks ? '确认并整理' : '确认'}
              showApplyAction={!tasks.organizeBookmarks}
              onApply={onApplyTaskResults}
              onBrokenLinkSelectionChange={onBrokenLinkSelectionChange ?? (() => {})}
              onDuplicateBookmarkSelectionChange={onDuplicateBookmarkSelectionChange ?? (() => {})}
            />
          ) : showInlineResultsRuntime ? (
            <ReviewWorkspaceResults
              workflow={workflow}
              suggestions={suggestions}
              taskResults={taskResults}
              loading={loading}
              generateProgress={generateProgress}
              transitionProgress={runtimeTransitionProgress}
              onCancelWorkspaceTasks={onCancelWorkspaceTasks}
              onGenerateSuggestions={onGenerateSuggestions}
              onRerunSuggestions={onRerunSuggestions}
              onCancelGenerateSuggestions={onCancelGenerateSuggestions}
              onApplySuggestions={onApplySuggestions}
              onApplyTaskResults={onApplyTaskResults}
              onRefreshResults={onRefreshResults}
              onBackToSelection={onBackToSelection}
              selectedScopeIds={selectedScopeIds}
              scopeGroups={scopeGroups}
            />
          ) : showWorkspaceShell ? (
            <ReviewTaskWorkspace
              groups={scopeGroups}
              selectedScopeIds={selectedScopeIds}
              onScopeChange={onScopeChange}
              scopeState={scopeState}
              onRetryScopeLoad={onRetryScopeLoad}
              tasks={tasks}
              onTasksChange={onTasksChange}
              onSubmit={onRunWorkspaceTasks}
              onCancel={onCancelWorkspaceTasks}
              onCancelGenerateSuggestions={onCancelGenerateSuggestions}
              onRerunSuggestions={onRerunSuggestions}
              executionState={executionState}
              generateProgress={generateProgress}
              loading={loading}
            />
          ) : hasInlineResults ? (
            <ReviewWorkspaceResults
              workflow={workflow}
              suggestions={suggestions}
              taskResults={taskResults}
              loading={loading}
              generateProgress={generateProgress}
              onCancelWorkspaceTasks={onCancelWorkspaceTasks}
              onGenerateSuggestions={onGenerateSuggestions}
              onRerunSuggestions={onRerunSuggestions}
              onCancelGenerateSuggestions={onCancelGenerateSuggestions}
              onApplySuggestions={onApplySuggestions}
              onApplyTaskResults={onApplyTaskResults}
              onRefreshResults={onRefreshResults}
              onBackToSelection={onBackToSelection}
              selectedScopeIds={selectedScopeIds}
              scopeGroups={scopeGroups}
            />
          ) : (
            <ReviewTaskWorkspace
              groups={scopeGroups}
              selectedScopeIds={selectedScopeIds}
              onScopeChange={onScopeChange}
              scopeState={scopeState}
              onRetryScopeLoad={onRetryScopeLoad}
              tasks={tasks}
              onTasksChange={onTasksChange}
              onSubmit={onRunWorkspaceTasks}
              onCancel={onCancelWorkspaceTasks}
              onCancelGenerateSuggestions={onCancelGenerateSuggestions}
              onRerunSuggestions={onRerunSuggestions}
              executionState={executionState}
              generateProgress={generateProgress}
              loading={loading}
            />
          )}
        </div>
      </div>
    </div>
  );
}
