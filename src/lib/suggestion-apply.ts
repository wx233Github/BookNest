import type { ActionableSuggestion } from '@/core/types/suggestion';

export type SuggestionApplyAction =
  | {
      kind: 'update_title';
      sourceId: string;
      payload: { title: string };
    }
  | {
      kind: 'move';
      sourceId: string;
      payload: { parentId: string };
    }
  | {
      kind: 'delete';
      sourceId: string;
    }
  | {
      kind: 'create_folder';
      sourceId: string;
      payload: { parentId: string; title: string; path: string };
    };

export type SuggestionApplyResult = void | { parentId: string };

export const getSuggestionApplyAction = (suggestion: ActionableSuggestion): SuggestionApplyAction | null => {
  if (suggestion.type === 'rename' && suggestion.newName) {
    return {
      kind: 'update_title' as const,
      sourceId: suggestion.sourceId,
      payload: { title: suggestion.newName },
    };
  }

  if (suggestion.type === 'move' && (suggestion.manualTargetParentId || suggestion.newParentId)) {
    return {
      kind: 'move' as const,
      sourceId: suggestion.sourceId,
      payload: { parentId: suggestion.manualTargetParentId || suggestion.newParentId! },
    };
  }

  if (suggestion.type === 'delete') {
    return {
      kind: 'delete' as const,
      sourceId: suggestion.sourceId,
    };
  }

  if (suggestion.type === 'create_folder' && suggestion.draftParentId && suggestion.draftFolderName && suggestion.draftFolderPath) {
    return {
      kind: 'create_folder' as const,
      sourceId: suggestion.sourceId,
      payload: {
        parentId: suggestion.draftParentId,
        title: suggestion.draftFolderName,
        path: suggestion.draftFolderPath,
      },
    };
  }

  return null;
};

export const buildAppliedSuggestion = (suggestion: ActionableSuggestion, appliedAt: string): ActionableSuggestion => ({
  ...suggestion,
  status: 'applied',
  appliedAt,
  errorMessage: undefined,
});

export const buildSkippedSuggestion = (suggestion: ActionableSuggestion): ActionableSuggestion => ({
  ...suggestion,
  status: 'skipped',
  errorMessage: '缺少可执行参数',
});

export const buildFailedSuggestion = (suggestion: ActionableSuggestion, error: unknown): ActionableSuggestion => ({
  ...suggestion,
  status: 'failed',
  errorMessage: error instanceof Error ? error.message : '执行失败',
});

export const executeSuggestionApplications = async (payload: {
  suggestions: ActionableSuggestion[];
  suggestionIds: string[];
  nowIso: string;
  applyAction: (action: SuggestionApplyAction) => Promise<SuggestionApplyResult>;
}): Promise<{
  appliedCount: number;
  nextSuggestions: ActionableSuggestion[];
}> => {
  const selectedSet = new Set(payload.suggestionIds);
  const targets = payload.suggestions.filter((suggestion) => selectedSet.has(suggestion.id));

  if (targets.length === 0) {
    return {
      appliedCount: 0,
      nextSuggestions: payload.suggestions,
    };
  }

  const nextSuggestions = [...payload.suggestions];

  for (const suggestion of targets) {
    const index = nextSuggestions.findIndex((item) => item.id === suggestion.id);
    if (index < 0) {
      continue;
    }

    try {
      if (suggestion.type === 'move' && !suggestion.manualTargetParentId && !suggestion.newParentId && suggestion.draftParentId && suggestion.draftFolderName && suggestion.draftFolderPath) {
        const createResult = await payload.applyAction({
          kind: 'create_folder',
          sourceId: suggestion.sourceId,
          payload: {
            parentId: suggestion.draftParentId,
            title: suggestion.draftFolderName,
            path: suggestion.draftFolderPath,
          },
        });

        if (!createResult || !('parentId' in createResult) || !createResult.parentId) {
          nextSuggestions[index] = buildSkippedSuggestion(nextSuggestions[index]!);
          continue;
        }

        await payload.applyAction({
          kind: 'move',
          sourceId: suggestion.sourceId,
          payload: { parentId: createResult.parentId },
        });
        nextSuggestions[index] = buildAppliedSuggestion(nextSuggestions[index]!, payload.nowIso);
        continue;
      }

      const action = getSuggestionApplyAction(suggestion);
      if (!action) {
        nextSuggestions[index] = buildSkippedSuggestion(nextSuggestions[index]!);
        continue;
      }

      await payload.applyAction(action);
      nextSuggestions[index] = buildAppliedSuggestion(nextSuggestions[index]!, payload.nowIso);
    } catch (error) {
      nextSuggestions[index] = buildFailedSuggestion(nextSuggestions[index]!, error);
    }
  }

  // 只算真正落地的条数：失败/跳过的建议也算在 targets 里，不能报成「已执行」
  const appliedCount = nextSuggestions.filter(
    (item) => selectedSet.has(item.id) && item.status === 'applied'
  ).length;
  return {
    appliedCount,
    nextSuggestions,
  };
};
