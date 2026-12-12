import {
  executeSuggestionApplications,
  type SuggestionApplyAction,
  type SuggestionApplyResult,
} from '@/lib/suggestion-apply';
import { updateSuggestionSelection, updateSuggestionSelections, updateSuggestionTargetFolder } from '@/lib/suggestion-updates';
import type { ActionableSuggestion } from '@/core/types/suggestion';

export const createSuggestionEntryActions = (deps: {
  getSuggestions: () => Promise<ActionableSuggestion[]>;
  setSuggestions: (suggestions: ActionableSuggestion[]) => Promise<void>;
  setCurrentSuggestions?: (suggestions: ActionableSuggestion[]) => void;
  executeApplications?: typeof executeSuggestionApplications;
  updateSelection?: typeof updateSuggestionSelection;
  updateSelections?: typeof updateSuggestionSelections;
  updateTargetFolder?: typeof updateSuggestionTargetFolder;
  applyBookmarkAction: (action: SuggestionApplyAction) => Promise<SuggestionApplyResult>;
  backupBeforeApply: () => Promise<void>;
  pushLog: (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
  now: () => string;
}) => {
  const executeApplications = deps.executeApplications ?? executeSuggestionApplications;
  const updateSelection = deps.updateSelection ?? updateSuggestionSelection;
  const updateSelections = deps.updateSelections ?? updateSuggestionSelections;
  const updateTargetFolder = deps.updateTargetFolder ?? updateSuggestionTargetFolder;
  const runNonCriticalEffect = async (effect: () => Promise<void>) => {
    try {
      await effect();
    } catch {
      return;
    }
  };

  return {
    applySuggestions: async (suggestionIds: string[], options?: { backupBeforeApply?: boolean }) => {
      const suggestions = await deps.getSuggestions();
      if (suggestionIds.length === 0) {
        return;
      }

      if (options?.backupBeforeApply) {
        await deps.backupBeforeApply();
      }

      const result = await executeApplications({
        suggestions,
        suggestionIds,
        nowIso: deps.now(),
        applyAction: deps.applyBookmarkAction,
      });

      if (result.appliedCount === 0) {
        return;
      }

      await deps.setSuggestions(result.nextSuggestions);
      deps.setCurrentSuggestions?.(result.nextSuggestions);
      // 一条建议基本对应一个书签，但不是一对一（建文件夹再移动算一条）：数目不同时补一句实际涉及的条数
      const requested = new Set(suggestionIds);
      const touchedBookmarks = new Set(
        result.nextSuggestions
          .filter((item) => requested.has(item.id) && item.status === 'applied')
          .map((item) => item.sourceId)
      ).size;
      const detail = touchedBookmarks > 0 && touchedBookmarks !== result.appliedCount
        ? `（涉及 ${touchedBookmarks} 个书签）`
        : '';
      await runNonCriticalEffect(() => deps.pushLog(`已执行 ${result.appliedCount} 条整理建议${detail}`, 'info'));
    },
    updateSuggestionSelection: async (suggestionId: string, selected: boolean) => {
      const suggestions = await deps.getSuggestions();
      const next = updateSelection(suggestions, suggestionId, selected);
      await deps.setSuggestions(next);
      deps.setCurrentSuggestions?.(next);
    },
    updateSuggestionSelections: async (suggestionIds: string[], selected: boolean) => {
      const suggestions = await deps.getSuggestions();
      const next = updateSelections(suggestions, suggestionIds, selected);
      await deps.setSuggestions(next);
      deps.setCurrentSuggestions?.(next);
    },
    updateSuggestionTargetFolder: async (suggestionId: string, payload: { parentId: string; parentTitle: string }) => {
      const suggestions = await deps.getSuggestions();
      const next = updateTargetFolder(suggestions, suggestionId, payload);
      await deps.setSuggestions(next);
      deps.setCurrentSuggestions?.(next);
    },
  };
};
