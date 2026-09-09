import type { TaskResultsState } from '@/core/types/task-results';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useState } from 'react';
import { BrokenLinksResultsSection, DuplicateBookmarksResultsSection } from '@/components/task-results-panel';

export function ReviewIssueConfirmation({
  taskResults,
  loading,
  onConfirm,
  confirmLabel = '确认',
  showApplyAction = false,
  onApply,
  onBrokenLinkSelectionChange,
  onDuplicateBookmarkSelectionChange,
}: {
  taskResults: TaskResultsState;
  loading: string | null;
  onConfirm: () => void;
  confirmLabel?: string;
  showApplyAction?: boolean;
  onApply?: (options: { backupBeforeApply: boolean }) => void;
  onBrokenLinkSelectionChange: (selectedIds: string[]) => void;
  onDuplicateBookmarkSelectionChange: (selectedIds: string[]) => void;
}) {
  const [backupBeforeApply, setBackupBeforeApply] = useState(true);

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
      <div className="min-h-0 flex-1 overflow-y-auto pb-12">
        <div className="space-y-2 px-2.5 py-2.5 sm:px-3">
          {taskResults.brokenLinks ? (
            <section className="p-0">
              <BrokenLinksResultsSection
                result={taskResults.brokenLinks}
                embedded
                compact
                onSelectionChange={onBrokenLinkSelectionChange}
              />
            </section>
          ) : null}

          {taskResults.duplicateBookmarks ? (
            <section className="p-0">
              <DuplicateBookmarksResultsSection
                result={taskResults.duplicateBookmarks}
                embedded
                compact
                onSelectionChange={onDuplicateBookmarkSelectionChange}
              />
            </section>
          ) : null}
        </div>
      </div>

      <div className="border-t border-border/75 bg-card px-3 py-2">
        {showApplyAction ? (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="flex min-w-0 items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
              <Switch checked={backupBeforeApply} onCheckedChange={setBackupBeforeApply} />
              <span className="truncate">自动备份</span>
            </div>
            <Button className="h-10 rounded-md px-4 text-sm font-semibold" onClick={() => onApply?.({ backupBeforeApply })} disabled={Boolean(loading)}>
              应用
            </Button>
          </div>
        ) : (
          <Button className="h-10 w-full rounded-md text-sm font-semibold" onClick={onConfirm} disabled={Boolean(loading)}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
