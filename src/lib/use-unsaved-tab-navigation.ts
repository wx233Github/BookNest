import { useCallback, useEffect, useState } from 'react';

type NavigationMode = 'push' | 'replace';

export type PendingNavigation<TTab extends string> = {
  tab: TTab;
  mode: NavigationMode;
} | null;

export function useUnsavedTabNavigation<TTab extends string>({
  activeTab,
  isDirty,
  resolveTabFromLocation,
  syncTabToUrl,
  setActiveTab,
  onSaveCurrent,
  onDiscardCurrent,
  onBeforeNavigate,
}: {
  activeTab: TTab;
  isDirty: boolean;
  resolveTabFromLocation: () => TTab;
  syncTabToUrl: (tab: TTab, mode: NavigationMode) => void;
  setActiveTab: (tab: TTab) => void;
  onSaveCurrent: () => Promise<void>;
  onDiscardCurrent: () => void;
  onBeforeNavigate: () => void;
}) {
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation<TTab>>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<'idle' | 'saving'>('idle');

  const commitTabChange = useCallback((nextTab: TTab, mode: NavigationMode) => {
    setActiveTab(nextTab);
    syncTabToUrl(nextTab, mode);
  }, [setActiveTab, syncTabToUrl]);

  const closePendingDialog = useCallback(() => {
    setConfirmOpen(false);
    setPendingNavigation(null);
    setDialogAction('idle');
  }, []);

  const completePendingNavigation = useCallback(() => {
    if (!pendingNavigation) {
      closePendingDialog();
      return;
    }

    onBeforeNavigate();
    commitTabChange(pendingNavigation.tab, pendingNavigation.mode);
    closePendingDialog();
  }, [closePendingDialog, commitTabChange, onBeforeNavigate, pendingNavigation]);

  const requestTabChange = useCallback((nextTab: TTab) => {
    if (nextTab === activeTab) {
      return;
    }

    if (isDirty) {
      setPendingNavigation({ tab: nextTab, mode: 'push' });
      setConfirmOpen(true);
      return;
    }

    commitTabChange(nextTab, 'push');
  }, [activeTab, commitTabChange, isDirty]);

  const handleSaveAndContinue = useCallback(async () => {
    try {
      setDialogAction('saving');
      await onSaveCurrent();
      completePendingNavigation();
    } catch {
      setDialogAction('idle');
    }
  }, [completePendingNavigation, onSaveCurrent]);

  const handleDiscardAndContinue = useCallback(() => {
    onDiscardCurrent();
    completePendingNavigation();
  }, [completePendingNavigation, onDiscardCurrent]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const onPopState = () => {
      const nextTab = resolveTabFromLocation();
      if (isDirty && nextTab !== activeTab) {
        syncTabToUrl(activeTab, 'replace');
        setPendingNavigation({ tab: nextTab, mode: 'replace' });
        setConfirmOpen(true);
        return;
      }
      setActiveTab(nextTab);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeTab, isDirty, resolveTabFromLocation, setActiveTab, syncTabToUrl]);

  return {
    confirmOpen,
    setConfirmOpen,
    dialogAction,
    pendingNavigation,
    requestTabChange,
    closePendingDialog,
    handleSaveAndContinue,
    handleDiscardAndContinue,
  };
}
