import { AIService } from '@/core/ai/service';
import type { Bookmark, BookmarkNode } from '@/core/types/bookmark';
import type { ActionableSuggestion, BookmarkSuggestion } from '@/core/types/suggestion';
import type { TaskResultsState } from '@/core/types/task-results';
import { getActiveAiProfile, getActiveAiProvider, normalizeAiSettings } from '@/lib/ai-settings';
import type { DashboardData, SettingsData } from '@/lib/dashboard-types';

import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';

export type ReviewProgressUpdate = {
  title: string;
  percent?: number;
  logs: string[];
  indeterminate?: boolean;
  trailingLabel?: string;
  processedCount?: number;
  totalCount?: number;
  speed?: string;
  remaining?: string;
  steps?: ReviewProgressStep[];
  currentStepLabel?: string;
  runtimeCard?: ReviewRuntimeCardState;
  error?: string;
};

export type ReviewProgressStep = {
  key: 'read' | 'prepare' | 'analyze' | 'write' | 'done';
  label: string;
  state: 'done' | 'active' | 'pending';
  detail?: string;
};

const REVIEW_PROGRESS_LABELS = {
  read: '正在读取已筛选的书签',
  prepare: '正在准备整理内容',
  analyze: '正在分批分析书签',
  write: '正在写入整理建议',
  done: '整理建议已生成',
} as const;

const buildReviewProgressSteps = (
  current: keyof typeof REVIEW_PROGRESS_LABELS,
  detail?: string
): ReviewProgressStep[] => {
  const order: Array<keyof typeof REVIEW_PROGRESS_LABELS> = ['read', 'prepare', 'analyze', 'write', 'done'];
  const currentIndex = order.indexOf(current);

  return order.map((key, index) => ({
    key,
    label: REVIEW_PROGRESS_LABELS[key],
    state: index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'pending',
    detail: key === current ? detail : undefined,
  }));
};

const createSuggestionId = (prefix: string, sourceId: string) => `${prefix}-${sourceId}`;

type FolderDescriptor = {
  id: string;
  path: string[];
  pathLabel: string;
};

const STAGING_FOLDER_KEYWORDS = ['待整理', '待查看', '待', '临时', '归档'];

const isStagingFolderName = (name: string) => STAGING_FOLDER_KEYWORDS.includes(name.trim());

const isStagingFolderPath = (path: string[]) => path.some((segment) => isStagingFolderName(segment));

type FlattenedBookmarkNode = {
  id: string;
  title: string;
  url: string;
  parentTitle: string;
  parentPath: string[];
};

const buildFolderDescriptors = (tree: BookmarkNode[]) => {
  const descriptors = new Map<string, FolderDescriptor>();

  const walk = (nodes: BookmarkNode[], path: string[] = []) => {
    for (const node of nodes) {
      if (!node.children) continue;
      const nextPath = node.title ? [...path, node.title] : path;
      if (node.id !== '0' && node.title) {
        descriptors.set(node.id, {
          id: node.id,
          path: nextPath,
          pathLabel: nextPath.join('/'),
        });
      }
      walk(node.children, nextPath);
    }
  };

  walk(tree);
  return descriptors;
};

export const flattenBookmarkNodes = (
  nodes: BookmarkNode[],
  items: FlattenedBookmarkNode[],
  parentTitle = '未分类',
  parentPath: string[] = []
) => {
  for (const node of nodes) {
    if (node.url) {
      items.push({
        id: node.id,
        title: node.title || '未命名书签',
        url: node.url,
        parentTitle,
        parentPath,
      });
    }

    if (node.children) {
      const nextTitle = node.title || parentTitle;
      const nextPath = node.title ? [...parentPath, node.title] : parentPath;
      flattenBookmarkNodes(node.children, items, nextTitle, nextPath);
    }
  }
};

export const buildFolderContext = (scopedTree: BookmarkNode[]) => {
  const folders: Array<{ id: string; path: string }> = [];

  const walk = (nodes: BookmarkNode[], path: string[] = []) => {
    for (const node of nodes) {
      if (!node.children) continue;
      const nextPath = node.title ? [...path, node.title] : path;
      if (node.id !== '0' && node.title && !isStagingFolderPath(nextPath)) {
        folders.push({ id: node.id, path: nextPath.join('/') });
      }
      walk(node.children, nextPath);
    }
  };

  walk(scopedTree);
  return folders.length > 0
    ? `可用目录：\n${folders.map((folder) => `- ${folder.id} | ${folder.path}`).join('\n')}`
    : '';
};

const mergeFolderDraftsIntoMoves = (suggestions: ActionableSuggestion[]) => {
  const folderDrafts = suggestions.filter((item) => item.type === 'create_folder');
  const executableSuggestions = suggestions.filter((item) => item.type !== 'create_folder');
  const consumedDraftIds = new Set<string>();

  const mergedExecutableSuggestions = executableSuggestions.map((suggestion) => {
    if (suggestion.type !== 'move' || suggestion.newParentId) {
      return suggestion;
    }

    const matchingDraft = folderDrafts.find((draft) => draft.sourceId === suggestion.sourceId);
    if (!matchingDraft) {
      return suggestion;
    }

    consumedDraftIds.add(matchingDraft.id);

    return {
      ...suggestion,
      draftParentId: matchingDraft.draftParentId,
      draftFolderName: matchingDraft.draftFolderName,
      draftFolderPath: matchingDraft.draftFolderPath,
    };
  });

  const standaloneFolderDrafts = folderDrafts.filter((draft) => !consumedDraftIds.has(draft.id));

  return [...mergedExecutableSuggestions, ...standaloneFolderDrafts];
};

const isSameFolderMove = (
  suggestion: ActionableSuggestion,
  bookmark: { title: string; url: string; parentTitle: string; parentPath?: string[] } | undefined,
  folders: Map<string, FolderDescriptor>
) => {
  if (suggestion.type !== 'move') return false;
  const targetId = suggestion.manualTargetParentId || suggestion.newParentId;
  if (!targetId || !bookmark) return false;
  const target = folders.get(targetId);
  if (!target) return false;
  const currentPath = bookmark.parentPath?.length ? bookmark.parentPath : bookmark.parentTitle ? [bookmark.parentTitle] : [];
  return currentPath.length > 0 && target.pathLabel === currentPath.join('/');
};

const isMoveIntoStagingFolder = (
  suggestion: ActionableSuggestion,
  bookmark: { title: string; url: string; parentTitle: string; parentPath?: string[] } | undefined,
  folders: Map<string, FolderDescriptor>
) => {
  if (suggestion.type !== 'move') return false;
  const targetId = suggestion.manualTargetParentId || suggestion.newParentId;
  if (!targetId || !bookmark) return false;
  const target = folders.get(targetId);
  if (!target) return false;
  const currentPath = bookmark.parentPath?.length ? bookmark.parentPath : bookmark.parentTitle ? [bookmark.parentTitle] : [];
  return currentPath.length > 0 && !isStagingFolderPath(currentPath) && isStagingFolderPath(target.path);
};

const shouldKeepSuggestion = (
  suggestion: ActionableSuggestion,
  bookmarkMap: Map<string, { id: string; title: string; url: string; parentTitle: string; parentPath?: string[] }>,
  folders: Map<string, FolderDescriptor>
) => {
  if (suggestion.type !== 'move') return true;
  const targetId = suggestion.manualTargetParentId || suggestion.newParentId;
  if (!targetId) return true;
  const bookmark = bookmarkMap.get(suggestion.sourceId);
  if (isSameFolderMove(suggestion, bookmark, folders)) return false;
  if (isMoveIntoStagingFolder(suggestion, bookmark, folders)) return false;
  return true;
};

export const buildSuggestionCandidates = (scopedTree: BookmarkNode[], taskResults: TaskResultsState) => {
  const bookmarks: FlattenedBookmarkNode[] = [];
  flattenBookmarkNodes(scopedTree, bookmarks);

  const bookmarkMap = new Map(bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  const blockedDeleteIds = new Set<string>();
  const selectedDeleteIds = new Set<string>();
  const actionableSuggestions: ActionableSuggestion[] = [];

  for (const item of taskResults.brokenLinks?.items ?? []) {
    if (item.selected) {
      selectedDeleteIds.add(item.id);
      const bookmark = bookmarkMap.get(item.id);
      actionableSuggestions.push({
        id: createSuggestionId('broken-delete', item.id),
        type: 'delete',
        sourceId: item.id,
        confidence: 1,
        reason: '已确认的失效链接，建议删除。',
        sourceTitle: bookmark?.title ?? item.title,
        sourceUrl: bookmark?.url ?? item.url,
        currentParentTitle: bookmark?.parentTitle,
        selected: true,
        status: 'pending',
        origin: 'rule',
      });
    }
  }

  for (const group of taskResults.duplicateBookmarks?.items ?? []) {
    for (const item of group.items) {
      if (item.selected) {
        blockedDeleteIds.add(item.id);
      } else {
        selectedDeleteIds.add(item.id);
        actionableSuggestions.push({
          id: createSuggestionId('duplicate-delete', item.id),
          type: 'delete',
          sourceId: item.id,
          confidence: 1,
          reason: '重复书签中未保留的项，建议删除。',
          sourceTitle: item.title,
          sourceUrl: item.url,
          currentParentTitle: item.parentTitle,
          selected: true,
          status: 'pending',
          origin: 'rule',
        });
      }
    }
  }

  const now = new Date().toISOString();
  const aiBookmarks = bookmarks
    .filter((bookmark) => !selectedDeleteIds.has(bookmark.id))
    .map<Bookmark>((bookmark) => ({
      id: bookmark.id,
      title: bookmark.title,
      url: bookmark.url,
      parentId: null,
      parentPath: bookmark.parentPath,
      createdAt: now,
      modifiedAt: now,
      platform: 'chrome',
    }));

  return {
    aiBookmarks,
    actionableSuggestions,
    bookmarkMap,
    blockedDeleteIds,
  };
};

export const mergeAiSuggestions = (
  aiSuggestions: BookmarkSuggestion[],
  bookmarkMap: Map<string, { id: string; title: string; url: string; parentTitle: string; parentPath?: string[] }>,
  blockedDeleteIds: Set<string>
) => aiSuggestions
  .filter((suggestion) => suggestion.type !== 'delete' || !blockedDeleteIds.has(suggestion.sourceId))
  .map<ActionableSuggestion>((suggestion) => {
    const bookmark = bookmarkMap.get(suggestion.sourceId)
      ?? Array.from(bookmarkMap.values()).find((item) => item.url === suggestion.sourceId)
      ?? (suggestion.newName
        ? Array.from(bookmarkMap.values()).find((item) => suggestion.newName?.includes(item.title) || item.title.includes(suggestion.newName ?? ''))
        : undefined);

    return {
      ...suggestion,
      sourceTitle: bookmark?.title ?? '原书签名称暂未匹配到',
      sourceUrl: bookmark?.url ?? '',
      currentParentTitle: bookmark?.parentTitle,
      selected: true,
      status: 'pending',
      origin: 'ai',
    };
  });

export const dedupeSuggestions = (suggestions: ActionableSuggestion[]) => {
  const seen = new Map<string, ActionableSuggestion>();
  for (const suggestion of suggestions) {
    const key = `${suggestion.type}:${suggestion.sourceId}`;
    const current = seen.get(key);
    if (!current || suggestion.confidence > current.confidence) {
      seen.set(key, suggestion);
    }
  }
  return Array.from(seen.values());
};

export const pushProgressLog = (logs: string[], message: string) => [...logs, message].slice(-5);

export const chunkItems = <T,>(items: T[], size: number) => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

export const buildSuggestionContext = (taskResults: TaskResultsState) => {
  const sections: string[] = [];

  if (taskResults.brokenLinks) {
    const selectedBrokenLinks = taskResults.brokenLinks.items.filter((item) => item.selected);
    if (selectedBrokenLinks.length > 0) {
      sections.push(`用户已筛选以下失效链接，优先考虑给出 delete 建议：\n${selectedBrokenLinks.map((item) => `- ${item.id} | ${item.title} | ${item.url} | ${item.message}`).join('\n')}`);
    }
  }

  if (taskResults.duplicateBookmarks) {
    const confirmedDuplicateGroups = taskResults.duplicateBookmarks.items
      .map((group) => {
        const keepers = group.items.filter((item) => item.selected);
        const candidates = group.items.filter((item) => !item.selected);

        if (keepers.length === 0) {
          return null;
        }

        return [
          `重复组：${group.url}`,
          `保留：${keepers.map((item) => `${item.id} | ${item.title}`).join('；')}`,
          candidates.length > 0 ? `候选清理：${candidates.map((item) => `${item.id} | ${item.title}`).join('；')}` : '候选清理：无',
        ].join('\n');
      })
      .filter(Boolean);

    if (confirmedDuplicateGroups.length > 0) {
      sections.push(`用户已筛选以下重复书签分组，保留项不要建议删除，未勾选项优先作为 delete 候选：\n${confirmedDuplicateGroups.join('\n\n')}`);
    }
  }

  return sections.join('\n\n');
};

export const createSuggestionGenerationAction = (deps: {
  getSettings: () => Promise<SettingsData | null>;
  loadTaskResults: () => Promise<TaskResultsState>;
  getTree: () => Promise<BookmarkNode[]>;
  pickScopedNodes: (tree: BookmarkNode[], scopeIds?: string[]) => BookmarkNode[];
  getScopeIds: () => string[];
  setAbortController: (controller: AbortController | null) => void;
  getSuggestions: () => Promise<ActionableSuggestion[]>;
  setSuggestions: (suggestions: ActionableSuggestion[]) => Promise<void>;
  restoreSuggestions: (suggestions: ActionableSuggestion[]) => Promise<void>;
  setCurrentSuggestions?: (suggestions: ActionableSuggestion[]) => void;
  clearSuggestions: () => Promise<void>;
  updateReviewStage: (stage: DashboardData['reviewWorkflow']['stage']) => void;
  pushLog: (message: string, level?: DashboardData['logs'][number]['level']) => Promise<void>;
  throwIfAborted: (signal?: AbortSignal) => void;
  createAiService?: typeof AIService.create;
}) => {
  const createAiService = deps.createAiService ?? AIService.create;

  return {
    run: async (
      signal?: AbortSignal,
      onProgress?: (state: ReviewProgressUpdate) => void
    ) => {
      const storedSettings = await deps.getSettings();
      if (!storedSettings) {
        await deps.pushLog('AI 配置无效，请先在设置中补全 AI 服务配置', 'error');
        return;
      }
      const settings = { ...storedSettings, ai: normalizeAiSettings(storedSettings.ai) };
      const taskResults = await deps.loadTaskResults();

      if (!settings.ai.enabled) {
        await deps.pushLog('AI 功能未启用，请在设置中开启 AI 功能', 'error');
        return;
      }

      const activeProvider = getActiveAiProvider(settings);
      const activeProfile = getActiveAiProfile(settings);
      const providerRequiresBaseUrl = activeProvider === 'azure';
      const providerRequiresApiKey = activeProvider !== 'ollama';

      if ((providerRequiresBaseUrl && !activeProfile.baseUrl) || (providerRequiresApiKey && !activeProfile.apiKey) || !activeProfile.model) {
        await deps.pushLog('AI 配置无效，请先在设置中补全 AI 服务配置', 'error');
        return;
      }

      const previousSuggestions = await deps.getSuggestions();
      let progressLogs: string[] = [];
      const startTime = Date.now();

      try {
        const internalAbortController = signal ? null : new AbortController();
        deps.setAbortController(internalAbortController);
        const activeSignal = signal ?? internalAbortController!.signal;
        const updateProgress = (
          stepKey: keyof typeof REVIEW_PROGRESS_LABELS,
          title: string,
          message: string,
          options?: {
            percent?: number;
            indeterminate?: boolean;
            trailingLabel?: string;
            detail?: string;
            processedCount?: number;
            totalCount?: number;
            runtimeCard?: ReviewRuntimeCardState;
          }
        ) => {
          progressLogs = pushProgressLog(progressLogs, message);
          const elapsed = (Date.now() - startTime) / 1000;
          let speed: string | undefined;
          let remaining: string | undefined;

          if (options?.processedCount && options?.totalCount && elapsed > 0) {
            const speedValue = options.processedCount / elapsed;
            speed = `${speedValue.toFixed(1)} 个/秒`;
            const remainingCount = options.totalCount - options.processedCount;
            if (speedValue > 0) {
              const remainingSeconds = Math.ceil(remainingCount / speedValue);
              if (remainingSeconds < 60) {
                remaining = `约 ${remainingSeconds} 秒`;
              } else {
                remaining = `约 ${Math.ceil(remainingSeconds / 60)} 分钟`;
              }
            }
          }

          onProgress?.({
            title,
            logs: progressLogs,
            ...options,
            speed,
            remaining,
            currentStepLabel: REVIEW_PROGRESS_LABELS[stepKey],
            runtimeCard: options?.runtimeCard,
            steps: buildReviewProgressSteps(stepKey, options?.detail),
          });
        };

        deps.throwIfAborted(activeSignal);

        const aiService = createAiService({
          provider: activeProvider,
          baseUrl: activeProfile.baseUrl,
          apiKey: activeProfile.apiKey,
          model: activeProfile.model,
          openaiApiMode: activeProvider === 'openai' ? activeProfile.openaiApiMode : undefined,
          maxBookmarks: settings.ai.maxBookmarks,
        });

        const tree = await deps.getTree();
        const scopedTree = deps.pickScopedNodes(tree, deps.getScopeIds());
        const { aiBookmarks, actionableSuggestions, bookmarkMap, blockedDeleteIds } = buildSuggestionCandidates(scopedTree, taskResults);
        const folderDescriptors = buildFolderDescriptors(tree);
        const folderContext = buildFolderContext(tree);
        const totalCandidates = aiBookmarks.length + actionableSuggestions.length;
        const directRuleCount = actionableSuggestions.length;
        const ignoredCount = Math.max(0, totalCandidates - aiBookmarks.length - directRuleCount);
        updateProgress('read', '正在读取筛选后的书签...', `读取筛选范围，发现 ${totalCandidates} 个候选书签`, {
          percent: 10,
          trailingLabel: '10%',
          processedCount: 0,
          totalCount: totalCandidates,
          runtimeCard: {
            title: '正在分析书签',
            statusLabel: '运行中',
            progressLabel: '1/1 批',
            percent: 10,
            summaryText: `本批 ${aiBookmarks.length} 条书签`,
            summaryHighlight: `已处理 0/${totalCandidates} 项`,
          },
        });
        updateProgress(
          'prepare',
          '正在准备整理内容...',
          `候选已分类：${aiBookmarks.length} 个进入 AI 判断，${directRuleCount} 个按规则直接处理${ignoredCount > 0 ? `，${ignoredCount} 个已忽略` : ''}`,
          { percent: 16, trailingLabel: '16%' }
        );
        updateProgress('prepare', '正在准备整理内容...', `已锁定 ${aiBookmarks.length} 个待整理书签`, { percent: 22, trailingLabel: '22%' });
        deps.throwIfAborted(activeSignal);

        const batchSize = Math.max(10, settings.ai.maxBookmarks || 50);
        const batches = chunkItems(aiBookmarks, batchSize);
        const allAiSuggestions: BookmarkSuggestion[] = [];

        if (aiBookmarks.length > batchSize) {
          updateProgress(
            'analyze',
            `正在分析第 1/${batches.length} 批...`,
            `共 ${aiBookmarks.length} 个书签，将分 ${batches.length} 批处理`,
            {
              percent: 28,
              trailingLabel: `1/${batches.length} 批`,
              detail: `当前批次：正在分析 ${Math.min(batchSize, aiBookmarks.length)} 个书签`,
              processedCount: 0,
              totalCount: aiBookmarks.length,
              runtimeCard: {
                title: '正在分析书签',
                statusLabel: '运行中',
                progressLabel: `1/${batches.length} 批`,
                percent: 28,
                summaryText: `本批 ${Math.min(batchSize, aiBookmarks.length)} 条书签`,
                summaryHighlight: `已处理 0/${aiBookmarks.length} 项`,
              },
            }
          );
        }

        for (const [index, batch] of batches.entries()) {
          deps.throwIfAborted(activeSignal);
          const completedBeforeCurrentBatch = Math.min(index * batchSize, aiBookmarks.length);
          updateProgress(
            'analyze',
            `正在分析第 ${index + 1}/${batches.length} 批...`,
            `正在分析 ${batch.length} 个书签`,
            {
              indeterminate: true,
              trailingLabel: `${index + 1}/${batches.length} 批`,
              detail: `当前批次：正在分析 ${batch.length} 个书签`,
              processedCount: completedBeforeCurrentBatch,
              totalCount: aiBookmarks.length,
              runtimeCard: {
                title: '正在分析书签',
                statusLabel: '运行中',
                progressLabel: `${index + 1}/${batches.length} 批`,
                percent: Math.min(90, Math.round(28 + ((index / Math.max(1, batches.length)) * 58))),
                summaryText: `本批 ${batch.length} 条书签`,
                summaryHighlight: `已处理 ${completedBeforeCurrentBatch}/${aiBookmarks.length} 项`,
              },
            }
          );

          const aiSuggestions = await aiService.analyzeBookmarks(
            batch,
            [buildSuggestionContext(taskResults), folderContext].filter(Boolean).join('\n\n'),
            activeSignal
          );
          allAiSuggestions.push(...aiSuggestions);
          const percent = Math.min(90, Math.round(28 + (((index + 1) / Math.max(1, batches.length)) * 58)));
          const completedCount = Math.min((index + 1) * batchSize, aiBookmarks.length);
          updateProgress(
            'analyze',
            `第 ${index + 1}/${batches.length} 批已完成`,
            `已完成 ${completedCount} 个书签分析`,
            {
              percent,
              trailingLabel: `${percent}%`,
              detail: `[Batch ${index + 1}] 分析完成，生成 ${aiSuggestions.length} 个移动指令`,
              processedCount: completedCount,
              totalCount: aiBookmarks.length,
              runtimeCard: {
                title: '正在分析书签',
                statusLabel: '运行中',
                progressLabel: `${index + 1}/${batches.length} 批`,
                percent,
                summaryText: `本批 ${batch.length} 条书签`,
                summaryHighlight: `已处理 ${completedCount}/${aiBookmarks.length} 项`,
              },
            }
          );
        }
        deps.throwIfAborted(activeSignal);

        updateProgress('write', '正在写入整理建议...', '正在写入整理建议...', { percent: 95, trailingLabel: '95%' });
        const rawSuggestions = dedupeSuggestions([...actionableSuggestions, ...mergeAiSuggestions(allAiSuggestions, bookmarkMap, blockedDeleteIds)]);
        const mergedSuggestions = mergeFolderDraftsIntoMoves(rawSuggestions);
        const suggestions = mergedSuggestions.filter((suggestion) => shouldKeepSuggestion(suggestion, bookmarkMap, folderDescriptors));
        const filteredSuggestionCount = mergedSuggestions.length - suggestions.length;

        if (filteredSuggestionCount > 0) {
          progressLogs = pushProgressLog(progressLogs, `已过滤 ${filteredSuggestionCount} 条无效整理建议`);
        }

        if (suggestions.length > 0) {
          await deps.setSuggestions(suggestions);
          deps.setCurrentSuggestions?.(suggestions);
          deps.updateReviewStage('suggestions_ready');
          const renameCount = suggestions.filter((s) => s.type === 'rename').length;
          const moveCount = suggestions.filter((s) => s.type === 'move').length;
          const deleteCount = suggestions.filter((s) => s.type === 'delete').length;
          const summary = [
            renameCount > 0 ? `${renameCount} 条重命名` : null,
            moveCount > 0 ? `${moveCount} 条移动` : null,
            deleteCount > 0 ? `${deleteCount} 条删除` : null,
          ]
            .filter(Boolean)
            .join('、');
          updateProgress('done', '整理建议已生成', `完成：${summary || '无建议'}`, { percent: 100, trailingLabel: '100%', processedCount: aiBookmarks.length, totalCount: totalCandidates });
          try {
            await deps.pushLog(`AI 建议生成完成，共生成 ${suggestions.length} 条建议`, 'info');
          } catch {
            return;
          }
          return;
        }

        await deps.clearSuggestions();
        deps.setCurrentSuggestions?.([]);
        deps.updateReviewStage('suggestions_ready');
        updateProgress('done', '整理建议已生成', '完成：当前范围没有需要整理的书签', { percent: 100, trailingLabel: '100%', processedCount: aiBookmarks.length, totalCount: totalCandidates });
        try {
          await deps.pushLog('AI 建议生成完成，未发现需要整理的书签', 'info');
        } catch {
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          await deps.pushLog('已取消生成整理建议', 'info');
          throw error;
        }
        const errorMessage = error instanceof Error ? error.message : '未知错误';
        const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('超时') || errorMessage.includes('ETIMEDOUT');
        onProgress?.({
          title: '处理失败',
          logs: progressLogs,
          error: isTimeout ? '服务器响应时间过长，请检查网络后重试' : errorMessage,
        });
        await deps.restoreSuggestions(previousSuggestions);
        deps.setCurrentSuggestions?.(previousSuggestions);
        await deps.pushLog(`AI 分析失败: ${errorMessage}`, 'error');
        throw error;
      } finally {
        deps.setAbortController(null);
      }
    },
  };
};
