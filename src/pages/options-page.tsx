import { useEffect, useRef } from 'react';
import { Loader2, Save } from 'lucide-react';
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
    activeTabMeta,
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
    handleDiscardChanges,
    handleSave,
    inboxDisableConfirm,
    pageSave,
    requestTabChange,
    restoreProgress,
    setBackupDialogError,
    syncPushConfirm,
    syncPullConfirm,
  } = page;

  const contentRef = useRef<HTMLDivElement>(null);

  // 换 tab 回到顶部：移动端是整页滚动，长页停在中间会让新页面看起来缺了开头
  useEffect(() => {
    window.scrollTo({ top: 0 });
    contentRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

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
            {/* 导航与保存合成一条吸顶块：滚多远都能换 tab、能保存，且不额外占高度 */}
            <div className="sticky top-0 z-30 -mx-4 border-b border-border bg-muted/95 px-2 py-2 backdrop-blur">
              <div className="flex items-center gap-2">
                <div className="options-tab-scroll min-w-0 flex-1 overflow-x-auto pb-0.5">
                  <nav className="flex min-w-max items-center gap-2 px-1 pr-5">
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
              <div className="mt-2 px-1">
                <span className="truncate text-[15px] font-semibold text-foreground">{activeTabMeta.title}</span>
              </div>
            </div>
          </div>

          {/* 桌面页头：标题取自 tab 配置，右侧是整页唯一的保存入口 */}
          <header className="mb-1 hidden pb-4 lg:block">
            <h1 className="text-lg font-semibold text-foreground">{activeTabMeta.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{activeTabMeta.description}</p>
          </header>

          <div
            ref={contentRef}
            className={cn('min-h-0 flex-1 overflow-visible pt-4 lg:overflow-y-auto', pageSave.visible && 'pb-24')}
          >

          {activeTab === 'dashboard' ? <DashboardTab page={page} /> : null}

          {activeTab === 'cloud' ? <CloudTab page={page} /> : null}

          {activeTab === 'ai' ? <AiTab page={page} /> : null}

          {activeTab === 'backup' ? <BackupTab page={page} /> : null}

          {activeTab === 'logs' ? <LogsTab page={page} /> : null}
          </div>
        </main>
      </div>

      {/* 浮动保存条：有未保存改动才出现，保存成功后 isDirty 归零、整条自动收起 */}
      {pageSave.visible ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-lg">
            <span className={cn('min-w-0 flex-1 truncate text-xs font-semibold', pageSave.hintToneClassName)}>{pageSave.hint}</span>
            <Button variant="ghost" size="sm" className="shrink-0" onClick={handleDiscardChanges} disabled={pageSave.loading}>
              撤销
            </Button>
            <Button size="sm" className="shrink-0" onClick={handleSave} disabled={pageSave.loading}>
              {pageSave.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {pageSave.label}
            </Button>
          </div>
        </div>
      ) : null}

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
