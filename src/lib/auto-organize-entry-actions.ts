import { getCurrentAutoOrganizeSuggestion, saveAutoOrganizeSuggestionQueue, updateRecentAutoOrganizeFolder } from '@/lib/auto-organize-queue';
import { buildAutoOrganizeApplyPlan, buildAutoOrganizeDismissPlan } from '@/lib/auto-organize-apply';
import { updateAutoOrganizeSuggestionTarget, updateAutoOrganizeSuggestionTitle } from '@/lib/auto-organize-updates';
import type { StorageAdapter } from '@/core/adapters/storage';
import type { AutoOrganizeSuggestion } from '@/core/types/auto-organize';
import type { DashboardData } from '@/lib/dashboard-types';

export const createAutoOrganizeEntryActions = (deps: {
  storageAdapter: Pick<StorageAdapter, 'getAutoOrganizeSuggestions' | 'setAutoOrganizeSuggestions' | 'setAutoOrganizeRecentFolder'>;
  getCurrentSuggestion?: (suggestionId?: string | null) => Promise<AutoOrganizeSuggestion | null>;
  saveSuggestionQueue?: typeof saveAutoOrganizeSuggestionQueue;
  buildApplyPlan?: typeof buildAutoOrganizeApplyPlan;
  buildDismissPlan?: typeof buildAutoOrganizeDismissPlan;
  updateRecentFolder?: typeof updateRecentAutoOrganizeFolder;
  updateBookmark: (bookmarkId: string, payload: { title: string }) => Promise<unknown>;
  moveBookmark: (bookmarkId: string, parentId: string) => Promise<unknown>;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>;
}) => {
  const getCurrentSuggestion =
    deps.getCurrentSuggestion
    ?? ((suggestionId?: string | null) => getCurrentAutoOrganizeSuggestion(deps.storageAdapter, suggestionId));
  const saveSuggestionQueue = deps.saveSuggestionQueue ?? saveAutoOrganizeSuggestionQueue;
  const buildApplyPlan = deps.buildApplyPlan ?? buildAutoOrganizeApplyPlan;
  const buildDismissPlan = deps.buildDismissPlan ?? buildAutoOrganizeDismissPlan;
  const updateRecentFolder = deps.updateRecentFolder ?? updateRecentAutoOrganizeFolder;
  const runNonCriticalEffect = async (effect: () => Promise<void>) => {
    try {
      await effect();
    } catch {
      return;
    }
  };

  return {
    updateTarget: async (payload: { suggestionId: string; parentId: string; parentPath: string }) => {
      const current = await getCurrentSuggestion(payload.suggestionId);
      if (!current) {
        return;
      }

      await saveSuggestionQueue(deps.storageAdapter, (suggestions) =>
        updateAutoOrganizeSuggestionTarget(suggestions, current.id, payload)
      );
    },
    updateTitle: async (payload: { suggestionId: string; title: string }) => {
      const current = await getCurrentSuggestion(payload.suggestionId);
      if (!current) {
        return;
      }

      await saveSuggestionQueue(deps.storageAdapter, (suggestions) =>
        updateAutoOrganizeSuggestionTitle(suggestions, current.id, payload.title)
      );
    },
    apply: async (suggestionId?: string | null) => {
      const suggestion = await getCurrentSuggestion(suggestionId);
      if (!suggestion) {
        return;
      }

      const suggestions = await deps.storageAdapter.getAutoOrganizeSuggestions();
      const plan = buildApplyPlan(suggestion, suggestions);

      if (plan.shouldUpdateTitle) {
        await deps.updateBookmark(plan.bookmarkId, { title: plan.nextTitle });
      }
      await deps.moveBookmark(plan.bookmarkId, plan.targetParentId);
      await deps.storageAdapter.setAutoOrganizeSuggestions(plan.remainingSuggestions);
      await runNonCriticalEffect(() => updateRecentFolder(deps.storageAdapter, plan.recentFolder));
      await runNonCriticalEffect(() => deps.pushLog(plan.logMessage, 'info'));
    },
    dismiss: async (suggestionId?: string | null) => {
      const suggestion = await getCurrentSuggestion(suggestionId);
      if (!suggestion) {
        return;
      }

      const suggestions = await deps.storageAdapter.getAutoOrganizeSuggestions();
      const plan = buildDismissPlan(suggestion, suggestions);
      await deps.storageAdapter.setAutoOrganizeSuggestions(plan.remainingSuggestions);
    },
  };
};
