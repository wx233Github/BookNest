import { useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { optionsBackupMeta, optionsConfigBackupMeta, optionsToastText } from '@/lib/app-config';
import { CONFIG_BACKUP_SCOPES } from '@/lib/config-backup';
import { ConfirmPopover } from '@/components/ui/confirm-popover';
import { useToast } from '@/components/ui/toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { bindSectionActions } from '@/lib/view-models';
import { cn, formatClock } from '@/lib/utils';
import { formatToastText } from '@/lib/toast-queue';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { SectionTable } from '@/components/section-table';
import { OptionsActionFeedback } from '@/components/options-action-feedback';
import { OptionsActionButtons } from '@/components/options-form-renderer';
import { BackupActionButtons } from '@/components/backup-action-buttons';
import { TableCell, TableRow } from '@/components/ui/table';

import type { OptionsPageState } from './use-options-page-state';

/** 备份条目副标题：书签数 · 文件夹数 · 总数（旧备份没有 folderCount 时只显示书签数） */
const formatBackupCounts = (file: { bookmarkCount?: number; folderCount?: number }): string | null => {
  if (typeof file.bookmarkCount !== 'number') return null;
  if (typeof file.folderCount !== 'number') {
    return formatToastText(optionsBackupMeta.bookmarkCountTemplate, { count: file.bookmarkCount });
  }
  const bookmarkOnly = Math.max(0, file.bookmarkCount - file.folderCount);
  return [
    formatToastText(optionsBackupMeta.bookmarkCountTemplate, { count: bookmarkOnly }),
    formatToastText(optionsBackupMeta.folderCountTemplate, { count: file.folderCount }),
    formatToastText(optionsBackupMeta.totalCountTemplate, { count: file.bookmarkCount }),
  ].join(' · ');
};



/** backup 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function BackupTab({ page }: { page: OptionsPageState }) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const importButtonRef = useRef<HTMLButtonElement>(null);
  const clearBookmarksButtonRef = useRef<HTMLButtonElement>(null);
  const [pendingImport, setPendingImport] = useState<{
    text: string;
    scopeLabel: string;
    bookmarkCount: number;
    logCount: number;
  } | null>(null);
  const { toast: pushToast } = useToast();
  const maxImportBytes = 5 * 1024 * 1024;
  const {
    areCloudActionsAvailable,
    backupFeedback,
    backupLastUpdatedAt,
    backupLoadError,
    backupRefreshPhase,
    backupSaveFeedback,
    backupSection,
    cloudActionsDisabledTitle,
    cloudBackups,
    cloudBackupsLoading,
    configBackupScope,
    configBackupBusy,
    setConfigBackupScope,
    handleExportConfigBackup,
    handleImportConfigBackupFile,
    handleInspectConfigBackupFile,
    draft,
    handleCreateBackup,
    handleDeleteClick,
    clearBookmarksBusy,
    clearBookmarksConfirm,
    handleClearLocalBookmarks,
    handleRestoreClick,
    handleToggleBackupPermanent,
    isCloudReady,
    isDirty,
    latestBackupFilename,
    loadCloudBackups,
    loading,
    onDraftChange,
    removingBackupFilename,
    requestTabChange,
    restoredBackupFilename,
    saveState,
  } = page;

  return (
    <>
<SectionCard>
        <div className="mb-4">
          <div className="text-base font-semibold text-foreground">{optionsConfigBackupMeta.sectionTitle}</div>
          <div className="mt-1 text-xs leading-5 text-muted-foreground">{optionsConfigBackupMeta.sectionHint}</div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{optionsConfigBackupMeta.scopeFieldLabel}</span>
            <Select value={configBackupScope} onValueChange={(value) => setConfigBackupScope(value as typeof configBackupScope)}>
              <SelectTrigger className="h-8 w-[150px] text-xs" aria-label={optionsConfigBackupMeta.scopeFieldLabel}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONFIG_BACKUP_SCOPES.map((option) => (
                  <SelectItem key={option.id} value={option.id} className="text-xs">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (file.size > maxImportBytes) {
                  pushToast({ title: '文件过大，请选择 5MB 以内的备份文件', tone: 'error' });
                  return;
                }
                void (async () => {
                  try {
                    const text = await file.text();
                    // 解析/解密/校验都在 lib 里：页面只负责拿预览结果问用户
                    const summary = await handleInspectConfigBackupFile(text);
                    if (!summary) {
                      pushToast({ title: optionsToastText.configBackupImportFailed, tone: 'error' });
                      return;
                    }
                    setPendingImport({
                      text,
                      scopeLabel: summary.scopeLabel,
                      bookmarkCount: summary.bookmarkCount,
                      logCount: summary.logCount,
                    });
                  } catch {
                    pushToast({ title: optionsToastText.configBackupImportFailed, tone: 'error' });
                  }
                })();
              }}
            />
            <Button
              ref={importButtonRef}
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs"
              onClick={() => importInputRef.current?.click()}
              disabled={configBackupBusy !== null}
            >
              {configBackupBusy === 'import' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              {optionsConfigBackupMeta.importButtonLabel}
            </Button>
            <Button
              size="sm"
              className="h-8 px-3 text-xs"
              disabled={configBackupBusy !== null}
              onClick={() => {
                void handleExportConfigBackup().then((file) => {
                  if (!file) return;
                  const blob = new Blob([file], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `${optionsConfigBackupMeta.exportFileNamePrefix}-${new Date().toISOString().slice(0, 10)}.json`;
                  link.click();
                  URL.revokeObjectURL(url);
                });
              }}
            >
              {optionsConfigBackupMeta.exportButtonLabel}
            </Button>
            <Button
              ref={clearBookmarksButtonRef}
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={clearBookmarksBusy}
              onClick={() => clearBookmarksConfirm.open(clearBookmarksButtonRef.current as HTMLButtonElement)}
            >
              {clearBookmarksBusy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              {optionsConfigBackupMeta.clearBookmarksButtonLabel}
            </Button>
          </div>
        </div>
      </SectionCard>
      <SectionCard className="mt-4">
  <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
    <div className="min-w-0">
      <div className="text-base font-semibold text-foreground">{backupSection.title}</div>
      <div className="mt-1 text-xs text-muted-foreground">
        {optionsBackupMeta.lastUpdatedPrefix}{' '}
        {backupLastUpdatedAt ? formatClock(backupLastUpdatedAt) : optionsBackupMeta.lastUpdatedPlaceholder}
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        className={cn(
          'h-8 px-2.5 text-xs',
          backupRefreshPhase === 'success' && 'border-success/40 text-success hover:bg-success/10 hover:text-success',
          backupRefreshPhase === 'error' && 'border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive'
        )}
        onClick={() => loadCloudBackups({ feedback: true })}
        disabled={backupRefreshPhase === 'loading' || !isCloudReady}
        title={!isCloudReady ? '请先完成 WebDAV 配置后再刷新备份列表' : undefined}
      >
        {backupRefreshPhase === 'loading' ? (
          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
        ) : backupRefreshPhase === 'success' ? (
          <Check className="mr-1 h-3.5 w-3.5" />
        ) : backupRefreshPhase === 'error' ? (
          <AlertCircle className="mr-1 h-3.5 w-3.5" />
        ) : (
          <RefreshCw className="mr-1 h-3.5 w-3.5" />
        )}
        {backupRefreshPhase === 'success'
          ? optionsBackupMeta.refreshSuccessLabel
          : backupRefreshPhase === 'error'
            ? optionsBackupMeta.retryLabel
            : optionsBackupMeta.refreshButtonLabel}
      </Button>
      <OptionsActionButtons
        actions={backupSection.headerActions.map((action) => ({
          ...action,
          className: 'h-8 px-2.5 text-xs',
          onClick: handleCreateBackup,
          loading: loading === 'createBackup',
          disabled: !areCloudActionsAvailable,
          title: !areCloudActionsAvailable ? cloudActionsDisabledTitle : undefined,
        }))}
      />
    </div>
  </div>
  <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-4">
    <div className="min-w-0 space-y-1">
      <div className="text-sm font-semibold text-foreground">{optionsBackupMeta.backupOnSyncLabel}</div>
      <div className="text-xs text-muted-foreground">
        {draft.webdav.enabled ? optionsBackupMeta.backupOnSyncDescription : optionsBackupMeta.backupOnSyncDisabledDescription}
      </div>
      {!draft.webdav.enabled ? (
        <button
          type="button"
          className="text-xs font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
          onClick={() => requestTabChange('cloud')}
        >
          {optionsBackupMeta.openCloudSettingsLabel}
        </button>
      ) : null}
    </div>
    <Switch
      className="mt-0.5 shrink-0"
      checked={draft.general.backupOnSync}
      onCheckedChange={(checked) => onDraftChange({ ...draft, general: { ...draft.general, backupOnSync: checked } })}
      disabled={!draft.webdav.enabled}
    />
  </div>
  <div className="flex justify-end">
    <OptionsActionButtons
      actions={bindSectionActions(backupSection.footerActions, { saveKey: 'saveBackup', saveState, isDirty })}
    />
  </div>
  {backupFeedback ? (
    <div className={cn('mt-2 text-xs font-medium', backupFeedback.tone === 'success' ? 'text-success' : 'text-destructive')}>
      {backupFeedback.message}
    </div>
  ) : (
    <OptionsActionFeedback message={backupSaveFeedback.message} toneClassName={backupSaveFeedback.toneClassName} className="mt-2" />
  )}
  {!isCloudReady ? (
    <div className="mt-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      请先完成 WebDAV 配置，再创建、恢复或删除备份。
    </div>
  ) : (
    <div className="mt-4">
      {backupLoadError ? (
        <div className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.06] px-2.5 py-2 text-xs text-destructive">
          <span className="min-w-0 flex-1 leading-5">{backupLoadError}</span>
          <button
            type="button"
            className="shrink-0 font-semibold underline underline-offset-2 hover:text-destructive/80"
            onClick={() => loadCloudBackups({ feedback: true })}
          >
            {optionsBackupMeta.retryLabel}
          </button>
        </div>
      ) : null}
      {cloudBackups === null ? (
        <div className="py-4 text-center text-xs text-muted-foreground">
          {cloudBackupsLoading ? optionsBackupMeta.loadingHint : optionsBackupMeta.idleHint}
        </div>
      ) : cloudBackups.length === 0 ? (
        <div className="py-4 text-center text-xs text-muted-foreground">{optionsBackupMeta.emptyHint}</div>
      ) : (
        <>
          <div className="hidden sm:block">
            <SectionTable
              className="w-full"
              headers={[
                optionsBackupMeta.tableHeaders[0],
                optionsBackupMeta.tableHeaders[1],
                optionsBackupMeta.tableHeaders[2],
                <span key="actions" className="block text-right">{optionsBackupMeta.tableHeaders[3]}</span>,
              ]}
            >
              {cloudBackups.map((file) => (
                <TableRow
                  key={file.filename}
                  className={cn(
                    file.filename === latestBackupFilename && 'animate-[backup-created_1800ms_ease-out]',
                    file.filename === removingBackupFilename && 'animate-[backup-removed_180ms_ease-in_forwards]',
                  )}
                >
                  <TableCell className="max-w-[160px] truncate text-xs">{file.filename}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {file.createdAt ? formatClock(file.createdAt) : '-'}
                    {formatBackupCounts(file) ? ` · ${formatBackupCounts(file)}` : ''}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{file.size ? `${Math.round(file.size / 1024)} KB` : '-'}</TableCell>
                  <TableCell className="text-right">
                    <BackupActionButtons
                      permanent={Boolean(file.permanent)}
                      restored={file.filename === restoredBackupFilename}
                      disabled={!areCloudActionsAvailable}
                      disabledHint={cloudActionsDisabledTitle}
                      onRestore={(anchor) => handleRestoreClick(file.filename, anchor)}
                      onTogglePermanent={() => handleToggleBackupPermanent(file.filename, !file.permanent)}
                      onDelete={(anchor) => handleDeleteClick(file.filename, anchor)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </SectionTable>
          </div>
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm sm:hidden">
            {cloudBackups.map((file) => (
              <div
                key={file.filename}
                className={cn(
                  'px-3.5 py-3',
                  file.filename === latestBackupFilename && 'animate-[backup-created_1800ms_ease-out]',
                  file.filename === removingBackupFilename && 'animate-[backup-removed_180ms_ease-in_forwards]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 break-all text-[14.5px] font-extrabold leading-[1.35] text-foreground">{file.filename}</div>
                  {file.permanent ? (
                    <span className="mt-0.5 shrink-0 rounded-full bg-primary/10 px-[9px] py-[3px] text-[10.5px] font-bold text-primary">
                      {optionsBackupMeta.permanentTagLabel}
                    </span>
                  ) : null}
                </div>
                <div className="mt-[5px] flex items-baseline gap-2 text-[12.5px] leading-5 tabular-nums text-muted-foreground">
                  <span className="min-w-0 flex-1">
                    {[file.createdAt ? formatClock(file.createdAt) : '-', formatBackupCounts(file)].filter(Boolean).join(' · ')}
                  </span>
                  {file.size ? <span className="shrink-0">{`${Math.round(file.size / 1024)}\u00a0KB`}</span> : null}
                </div>
                <BackupActionButtons
                  permanent={Boolean(file.permanent)}
                  restored={file.filename === restoredBackupFilename}
                  disabled={!areCloudActionsAvailable}
                  disabledHint={cloudActionsDisabledTitle}
                  onRestore={(anchor) => handleRestoreClick(file.filename, anchor)}
                  onTogglePermanent={() => handleToggleBackupPermanent(file.filename, !file.permanent)}
                  onDelete={(anchor) => handleDeleteClick(file.filename, anchor)}
                  className="mt-[11px]"
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )}
</SectionCard>
      <ConfirmPopover
        open={pendingImport !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingImport(null);
        }}
        anchor={importButtonRef.current}
        title={optionsConfigBackupMeta.importConfirmTitle}
        description={
          pendingImport
            ? `${optionsConfigBackupMeta.importConfirmDescription}（${pendingImport.scopeLabel}，${pendingImport.bookmarkCount} 个书签）`
            : ''
        }
        confirmText={optionsConfigBackupMeta.importButtonLabel}
        pending={configBackupBusy === 'import'}
        onConfirm={() => {
          const text = pendingImport?.text;
          setPendingImport(null);
          if (text) void handleImportConfigBackupFile(text);
        }}
      />
      <ConfirmPopover
        open={clearBookmarksConfirm.isOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) clearBookmarksConfirm.close();
        }}
        anchor={clearBookmarksConfirm.anchor}
        title={optionsConfigBackupMeta.clearBookmarksConfirmTitle}
        description={optionsConfigBackupMeta.clearBookmarksConfirmDescription}
        confirmText={optionsConfigBackupMeta.clearBookmarksConfirmLabel}
        tone="danger"
        pending={clearBookmarksBusy}
        onConfirm={() => void handleClearLocalBookmarks()}
      />
    </>
  );
}
