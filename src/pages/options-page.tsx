import { optionsBackupMeta, optionsConfirmText, optionsNavItems } from '@/lib/app-config';
import { cn } from '@/lib/utils';
import { formatToastText } from '@/lib/toast-queue';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/brand-mark';
import { ConfirmPopover } from '@/components/ui/confirm-popover';

import { useOptionsPageState, type OptionsPageProps } from '@/pages/options/use-options-page-state';
import { DashboardTab } from '@/pages/options/dashboard-tab';
import { CloudTab } from '@/pages/options/cloud-tab';
import { AiTab } from '@/pages/options/ai-tab';
import { BackupTab } from '@/pages/options/backup-tab';
import { LogsTab } from '@/pages/options/logs-tab';

export function OptionsPage(props: OptionsPageProps) {
  const page = useOptionsPageState(props);
  const {
    activeTab,
    activeTabButtonRef,
    backupConfirm,
    backupDialogError,
    backupSubmitting,
    clearLogsConfirm,
    confirmBackupAction,
    confirmClearLogs,
    confirmDisableInbox,
    confirmSyncPush,
    confirmSyncPull,
    data,
    inboxDisableConfirm,
    requestTabChange,
    restoreProgress,
    setBackupDialogError,
    syncPushConfirm,
    syncPullConfirm,
  } = page;

  return (
      <div className="min-h-screen bg-muted text-foreground lg:min-h-screen lg:h-auto">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-4 lg:min-h-screen lg:flex-row lg:gap-6 lg:px-6 lg:py-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="mb-6 flex items-center gap-3 px-1 text-sm font-semibold text-foreground/80">
            <BrandMark />
          </div>
          <nav className="space-y-1">
             {optionsNavItems.map((item) => (
              <Button
                key={item.id}
                onClick={() => requestTabChange(item.id)}
                variant="ghost"
                size="sm"
                className={cn(
                    'w-full justify-start gap-3 rounded-md px-3 py-2 text-sm font-semibold',

                  activeTab === item.id
                    ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Button>
            ))}
          </nav>
        </aside>

        <main className="flex min-h-0 flex-1 flex-col">
          <div className="lg:hidden">
            <div className="mb-3 flex items-center gap-3 px-1 text-sm font-semibold text-foreground/80">
              <BrandMark compact />
            </div>
            <div className="options-tab-scroll -mx-1 overflow-x-auto pb-1">
              <nav className="flex min-w-max items-center gap-2 px-1">
                {optionsNavItems.map((item) => (
                  <Button
                    key={item.id}
                    ref={activeTab === item.id ? activeTabButtonRef : undefined}
                    onClick={() => requestTabChange(item.id)}
                    variant="ghost"
                    size="sm"
                    className={cn(
                      'h-9 shrink-0 rounded-full border px-3 text-sm font-semibold',
                      activeTab === item.id
                        ? 'border-border bg-card text-foreground shadow-sm'
                        : 'border-transparent bg-background/70 text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <item.icon className="mr-1.5 h-4 w-4" />
                    {item.label}
                  </Button>
                ))}
              </nav>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-visible pt-4 lg:overflow-y-auto">
          {activeTab === 'dashboard' ? <DashboardTab page={page} /> : null}

          {activeTab === 'cloud' ? <CloudTab page={page} /> : null}

          {activeTab === 'ai' ? <AiTab page={page} /> : null}

          {activeTab === 'backup' ? <BackupTab page={page} /> : null}

          {activeTab === 'logs' ? <LogsTab page={page} /> : null}
          </div>
        </main>
      </div>
      <ConfirmPopover
        open={inboxDisableConfirm.isOpen}
        onOpenChange={(open) => {
          if (!open) inboxDisableConfirm.close();
        }}
        anchor={inboxDisableConfirm.anchor}
        title={optionsConfirmText.closeInbox.title}
        description={optionsConfirmText.closeInbox.description}
        confirmText={optionsConfirmText.closeInbox.confirm}
        tone="danger"
        onConfirm={confirmDisableInbox}
      />
      <ConfirmPopover
        open={backupConfirm.isOpen}
        onOpenChange={(open) => {
          if (!open && !backupSubmitting) {
            backupConfirm.close();
            setBackupDialogError('');
          }
        }}
        anchor={backupConfirm.anchor}
        title={backupConfirm.payload?.type === 'restore' ? optionsConfirmText.restoreBackup.title : optionsConfirmText.deleteBackup.title}
        description={formatToastText(
          backupConfirm.payload?.type === 'restore' ? optionsConfirmText.restoreBackup.description : optionsConfirmText.deleteBackup.description,
          { filename: backupConfirm.payload?.filename ?? '' }
        )}
        confirmText={
          backupConfirm.payload?.type === 'restore' ? optionsConfirmText.restoreBackup.confirm : optionsConfirmText.deleteBackup.confirm
        }
        tone="danger"
        pending={backupSubmitting}
        pendingText={
          restoreProgress
            ? formatToastText(optionsBackupMeta.restoringTemplate, {
                processed: restoreProgress.processed,
                total: restoreProgress.total,
              })
            : undefined
        }
        errorMessage={backupDialogError || undefined}
        onConfirm={confirmBackupAction}
      />
      <ConfirmPopover
        open={clearLogsConfirm.isOpen}
        onOpenChange={(open) => {
          if (!open) clearLogsConfirm.close();
        }}
        anchor={clearLogsConfirm.anchor}
        title={optionsConfirmText.clearLogs.title}
        description={formatToastText(optionsConfirmText.clearLogs.description, { count: data.logs.length })}
        confirmText={optionsConfirmText.clearLogs.confirm}
        tone="danger"
        onConfirm={confirmClearLogs}
      />
      <ConfirmPopover
        open={syncPushConfirm.isOpen}
        onOpenChange={(open) => {
          if (!open) syncPushConfirm.close();
        }}
        anchor={syncPushConfirm.anchor}
        title={optionsConfirmText.syncPush.title}
        description={optionsConfirmText.syncPush.description}
        confirmText={optionsConfirmText.syncPush.confirm}
        tone="danger"
        onConfirm={confirmSyncPush}
      />
      <ConfirmPopover
        open={syncPullConfirm.isOpen}
        onOpenChange={(open) => {
          if (!open) syncPullConfirm.close();
        }}
        anchor={syncPullConfirm.anchor}
        title={optionsConfirmText.syncPull.title}
        description={optionsConfirmText.syncPull.description}
        confirmText={optionsConfirmText.syncPull.confirm}
        tone="danger"
        onConfirm={confirmSyncPull}
      />
    </div>
  );
}
