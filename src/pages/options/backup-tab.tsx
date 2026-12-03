import { useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { optionsBackupMeta, optionsConfigBackupMeta, optionsToastText } from '@/lib/app-config';
import { CONFIG_BACKUP_SCOPES } from '@/lib/config-backup';
import { ConfirmPopover } from '@/components/ui/confirm-popover';
import { useToast } from '@/components/ui/toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn, formatDayStamp } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { SettingsSection } from '@/components/settings-section';
import { OptionsActionButtons } from '@/components/options-form-renderer';
import { BackupActionButtons } from '@/components/backup-action-buttons';
import { getBackupRows } from '@/lib/view-models';

import type { OptionsPageState } from './use-options-page-state';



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
    backupSection,
    cloudActionsDisabledTitle,
    cloudBackups,
    cloudBackupsLoading,
    configBackupScope,
    configBackupBusy,
    setConfigBackupScope,
    draft,
    handleCreateBackup,
    handleDeleteClick,
    clearBookmarksBusy,
    clearBookmarksConfirm,
    handleClearLocalBookmarks,
    handleExportConfigBackup,
    handleImportConfigBackupFile,
    handleInspectConfigBackupFile,
    handleRestoreClick,
    handleToggleBackupPermanent,
    isCloudReady,
    loadCloudBackups,
    latestBackupFilename,
    loading,
    onDraftChange,
    requestTabChange,
    removingBackupFilename,
    restoredBackupFilename,
  } = page;

  // 展示层只算一次：时间戳、相对时间、条目数、体积都来自同一份列表
  const backupRows = cloudBackups ? getBackupRows(cloudBackups, { restoredFilename: restoredBackupFilename }) : [];
  const retention = draft.webdav.snapshotRetention ?? 10;
  const policyText = optionsBackupMeta.policyTemplate
    .replace('{count}', String(retention))
    .replace('{time}', backupLastUpdatedAt ? formatDayStamp(backupLastUpdatedAt) : optionsBackupMeta.policyTimePlaceholder);

  const exportConfigBackup = () => {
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
  };

  return (
    <>
      <SectionCard>
        <SettingsSection label={optionsConfigBackupMeta.sectionTitle}>
          <p className="text-xs leading-5 text-muted-foreground">{optionsConfigBackupMeta.sectionHint}</p>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{optionsConfigBackupMeta.scopeFieldLabel}</span>
              <Select value={configBackupScope} onValueChange={(value) => setConfigBackupScope(value as typeof configBackupScope)}>
                <SelectTrigger className="h-9 w-[150px] text-sm" aria-label={optionsConfigBackupMeta.scopeFieldLabel}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONFIG_BACKUP_SCOPES.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

          {/* 三个动作三等分：备份这件事就三件事，谁也不该藏进菜单；桌面收窄右对齐 */}
          <div className="grid grid-cols-3 gap-1.5 sm:ml-auto sm:flex sm:items-center sm:gap-2">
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
            <Button className="h-9 w-full sm:w-auto sm:px-4" disabled={configBackupBusy !== null} onClick={exportConfigBackup}>
              {optionsConfigBackupMeta.exportButtonLabel}
            </Button>
            <Button
              ref={importButtonRef}
              variant="outline"
              className="h-9 w-full sm:w-auto sm:px-4"
              onClick={() => importInputRef.current?.click()}
              disabled={configBackupBusy !== null}
            >
              {configBackupBusy === 'import' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              {optionsConfigBackupMeta.importButtonLabel}
            </Button>
            <Button
              ref={clearBookmarksButtonRef}
              variant="outline"
              className="h-9 w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto sm:px-4"
              disabled={clearBookmarksBusy}
              onClick={() => clearBookmarksConfirm.open(clearBookmarksButtonRef.current as HTMLButtonElement)}
            >
              {clearBookmarksBusy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              {optionsConfigBackupMeta.clearBookmarksButtonLabel}
            </Button>
          </div>
          </div>
        </SettingsSection>
      </SectionCard>

      <SectionCard className="mt-4">
        <SettingsSection
          label={optionsBackupMeta.snapshotSectionTitle}
          aside={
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
          }
        >
          {/* 同步时备份：一行说清，不再单独占一个边框盒 */}
          <div className="flex items-start gap-3 border-b border-border pb-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-foreground">{optionsBackupMeta.backupOnSyncLabel}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {draft.webdav.enabled ? optionsBackupMeta.backupOnSyncDescription : optionsBackupMeta.backupOnSyncDisabledDescription}
                {!draft.webdav.enabled ? (
                  <button
                    type="button"
                    className="ml-1 font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
                    onClick={() => requestTabChange('cloud')}
                  >
                    {optionsBackupMeta.openCloudSettingsLabel}
                  </button>
                ) : null}
              </div>
            </div>
            <Switch
              className="mt-0.5 shrink-0"
              checked={draft.general.backupOnSync}
              onCheckedChange={(checked) => onDraftChange({ ...draft, general: { ...draft.general, backupOnSync: checked } })}
              disabled={!draft.webdav.enabled}
            />
          </div>

          <p className="text-xs text-muted-foreground">{policyText}</p>

          {backupFeedback ? (
            <div className={cn('text-xs font-medium', backupFeedback.tone === 'success' ? 'text-success' : 'text-destructive')}>
              {backupFeedback.message}
            </div>
          ) : null}

          {!isCloudReady ? (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              请先完成 WebDAV 配置，再创建、恢复或删除备份。
            </div>
          ) : backupLoadError ? (
            // 重试入口就是上面的刷新按钮，这里不再重复一个链接
            <div className="rounded-lg border border-destructive/30 bg-destructive/[0.06] px-2.5 py-2 text-xs leading-5 text-destructive">
              {backupLoadError}
            </div>
          ) : cloudBackups === null ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              {cloudBackupsLoading ? optionsBackupMeta.loadingHint : optionsBackupMeta.idleHint}
            </div>
          ) : backupRows.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">{optionsBackupMeta.emptyHint}</div>
          ) : (
            // 每条快照一张卡，宽屏两列：时间是主信息，动作三等分撑满卡片
            <div className="grid gap-2.5 sm:grid-cols-2">
              {backupRows.map((row) => (
                <div
                  key={row.filename}
                  title={row.filename}
                  className={cn(
                    'rounded-xl border p-3',
                    row.isLatest && !row.permanent ? 'border-primary/35 bg-primary/[0.04]' : 'border-border',
                    row.filename === latestBackupFilename && 'animate-[backup-created_1800ms_ease-out]',
                    row.filename === removingBackupFilename && 'animate-[backup-removed_180ms_ease-in_forwards]'
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{row.stamp}</span>
                    {row.permanent ? (
                      <span className="shrink-0 rounded-full bg-[hsl(38_92%_50%/0.16)] px-2 py-0.5 text-[10.5px] font-bold text-[hsl(38_92%_30%)]">
                        {optionsBackupMeta.permanentTagLabel}
                      </span>
                    ) : row.isLatest ? (
                      <span className="shrink-0 text-[10.5px] font-bold text-primary">{optionsBackupMeta.latestTagLabel}</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {[row.relative, row.itemCountLabel, row.sizeLabel].filter(Boolean).join(' · ')}
                  </div>
                  <BackupActionButtons
                    layout="thirds"
                    className="mt-2"
                    permanent={row.permanent}
                    restored={row.restored}
                    disabled={!areCloudActionsAvailable}
                    disabledHint={cloudActionsDisabledTitle}
                    onRestore={(anchor) => handleRestoreClick(row.filename, anchor)}
                    onTogglePermanent={() => handleToggleBackupPermanent(row.filename, !row.permanent)}
                    onDelete={(anchor) => handleDeleteClick(row.filename, anchor)}
                  />
                </div>
              ))}
            </div>
          )}
        </SettingsSection>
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
