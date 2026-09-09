import { Check, ChevronRight, ExternalLink, FolderInput, FolderPlus, FolderTree, PencilLine, Trash2 } from 'lucide-react';
import { Fragment } from 'react';
import type { ActionableSuggestion } from '@/core/types/suggestion';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const checkboxClassName = ({ checked = false }: { checked?: boolean }) =>
  cn(
    'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
    checked ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_0_1px_rgba(79,111,255,0.12)]' : 'border-slate-300 bg-background text-transparent'
  );

const suggestionTypeMeta = {
  rename: { label: '重命名', icon: PencilLine },
  move: { label: '移动', icon: FolderTree },
  delete: { label: '删除', icon: Trash2 },
  create_folder: { label: '建目录', icon: FolderPlus },
} as const;

const flattenFolders = (scopeGroups: ReviewScopeGroup[]) =>
  scopeGroups.flatMap((group) =>
    group.options
      .filter((option) => option.type === 'root' || option.type === 'folder')
      .map((option) => ({ id: option.id, title: option.title, groupTitle: group.title, path: option.path ?? `${group.title} / ${option.title}` }))
  );

const getWeakUrlLabel = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

type SuggestionGroup = {
  key: string;
  sourceId: string;
  sourceTitle: string;
  sourceUrl: string;
  currentParentTitle?: string;
  selected: boolean;
  statuses: ActionableSuggestion['status'][];
  entries: ActionableSuggestion[];
};

type SuggestionBucket = {
  key: string;
  targetLabel: string;
  targetParentId: string | null;
  kind: 'target-folder' | 'delete' | 'rename';
  hasMoveEntries: boolean;
  entries: SuggestionGroup[];
};

const getBucketDisplayLabel = (
  kind: SuggestionBucket['kind'],
  bucketKey: string,
  targetParentId: string | null,
  targetLabel: string,
  folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>
) => {
  if (kind !== 'target-folder') {
    return targetLabel;
  }

   if (bucketKey.startsWith('target-draft:') || bucketKey.startsWith('target-draft-parent:')) {
    return targetLabel;
  }

  const matchedFolder = targetParentId ? folderOptions.find((option) => option.id === targetParentId) : null;
  return matchedFolder?.path || targetLabel;
};

const handleBucketTargetFolderChange = (
  bucket: SuggestionBucket,
  value: string,
  folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>,
  onTargetFolderChange: (suggestionId: string, payload: { parentId: string; parentTitle: string }) => void
) => {
  const target = folderOptions.find((option) => option.id === value);
  if (!target) {
    return;
  }

  bucket.entries.forEach((group) => {
    group.entries
      .filter((entry) => entry.type === 'move')
      .forEach((entry) => {
        onTargetFolderChange(entry.id, { parentId: target.id, parentTitle: target.path });
      });
  });
};

const unresolvedTargetLabel = '目标位置待确认';

const getShortTargetLabel = (label: string) => {
  const segments = label.split('/').map((segment) => segment.trim()).filter(Boolean);
  if (segments.length <= 1) {
    return label;
  }

  const [root, ...rest] = segments;
  if (['书签栏', '其他书签', 'Bookmarks Bar', 'Other Bookmarks'].includes(root) && rest.length > 0) {
    return rest.join(' / ');
  }

  return segments.join(' / ');
};

const findMatchingFolderDraft = (entries: ActionableSuggestion[], moveEntry: ActionableSuggestion) =>
  entries.find(
    (entry) =>
      entry.type === 'create_folder'
      && entry.sourceId === moveEntry.sourceId
      && entry.draftFolderPath
  );

const getMoveTargetLabel = (suggestion: ActionableSuggestion, folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>) => {
  if (suggestion.manualTargetParentTitle) return suggestion.manualTargetParentTitle;
  if (suggestion.draftFolderPath) return suggestion.draftFolderPath;
  if (!suggestion.newParentId) return '';
  const matched = folderOptions.find((option) => option.id === suggestion.newParentId);
  return matched ? matched.path : '目标文件夹未找到';
};

const groupSuggestions = (
  suggestions: ActionableSuggestion[],
  folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>
): SuggestionGroup[] => {
  const groups = new Map<string, SuggestionGroup>();

  for (const suggestion of suggestions) {
    const key = suggestion.sourceId || suggestion.id;
    const current = groups.get(key);

    if (!current) {
      groups.set(key, {
        key,
        sourceId: suggestion.sourceId,
        sourceTitle: suggestion.sourceTitle,
        sourceUrl: suggestion.sourceUrl,
        currentParentTitle: suggestion.currentParentTitle,
        selected: suggestion.selected,
        statuses: [suggestion.status],
        entries: [suggestion],
      });
      continue;
    }

    current.entries.push(suggestion);
    current.selected = current.selected || suggestion.selected;
    current.statuses.push(suggestion.status);
    current.currentParentTitle = current.currentParentTitle || suggestion.currentParentTitle;
    const preferredTitle = current.entries.find((item) => item.type === 'rename' && item.newName)?.newName;
    if (preferredTitle) {
      current.sourceTitle = preferredTitle;
    }
  }

  return Array.from(groups.values()).map((group) => {
    const renameEntry = group.entries.find((entry) => entry.type === 'rename' && entry.newName);
    const moveEntry = group.entries.find((entry) => entry.type === 'move');
    const folderDraft = moveEntry ? findMatchingFolderDraft(group.entries, moveEntry) : undefined;

    return {
      ...group,
      sourceTitle: renameEntry?.newName || group.sourceTitle,
      entries: group.entries.sort((left, right) => {
        const order = { rename: 0, create_folder: 1, move: 2, delete: 3 } as const;
        return order[left.type] - order[right.type];
      }).map((entry) => ({
        ...entry,
        draftParentId: entry.draftParentId || folderDraft?.draftParentId,
        draftFolderName: entry.draftFolderName || folderDraft?.draftFolderName,
        draftFolderPath: entry.draftFolderPath || folderDraft?.draftFolderPath,
        manualTargetParentTitle: entry.manualTargetParentTitle || getMoveTargetLabel(entry, folderOptions),
      })),
    };
  });
};

const getGroupTargetMeta = (
  group: SuggestionGroup,
  folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>
) => {
  const moveEntry = group.entries.find((entry) => entry.type === 'move');
  if (moveEntry) {
    const resolvedTargetId = moveEntry.manualTargetParentId || moveEntry.newParentId || null;
    const resolvedTargetLabel = moveEntry.manualTargetParentTitle || getMoveTargetLabel(moveEntry, folderOptions) || unresolvedTargetLabel;

    if (resolvedTargetId) {
      const matchedFolder = folderOptions.find((option) => option.id === resolvedTargetId);
      const identityKey = matchedFolder ? `target-id:${matchedFolder.id}` : `target-unresolved:${resolvedTargetId}`;
      return {
        kind: 'target-folder' as const,
        identityKey,
        targetLabel: resolvedTargetLabel,
        targetParentId: resolvedTargetId,
      };
    }

    if (moveEntry.draftFolderPath) {
      return {
        kind: 'target-folder' as const,
        identityKey: moveEntry.draftParentId ? `target-draft-parent:${moveEntry.draftParentId}:${moveEntry.draftFolderPath}` : `target-draft:${moveEntry.draftFolderPath}`,
        targetLabel: moveEntry.draftFolderPath,
        targetParentId: moveEntry.draftParentId || null,
      };
    }

    return {
      kind: 'target-folder' as const,
      identityKey: `target-unresolved:${group.key}`,
      targetLabel: unresolvedTargetLabel,
      targetParentId: null,
    };
  }

  if (group.entries.some((entry) => entry.type === 'rename')) {
    return {
      kind: 'rename' as const,
      identityKey: 'rename-only',
      targetLabel: '重命名',
      targetParentId: null,
    };
  }

  const createFolderEntry = group.entries.find((entry) => entry.type === 'create_folder');
  if (createFolderEntry?.draftFolderPath) {
    return {
      kind: 'target-folder' as const,
      identityKey: createFolderEntry.draftParentId ? `target-draft-parent:${createFolderEntry.draftParentId}:${createFolderEntry.draftFolderPath}` : `target-draft:${createFolderEntry.draftFolderPath}`,
      targetLabel: createFolderEntry.draftFolderPath,
      targetParentId: createFolderEntry.draftParentId || null,
    };
  }

  if (group.entries.some((entry) => entry.type === 'delete')) {
    return {
      kind: 'delete' as const,
      identityKey: 'delete',
      targetLabel: '删除项',
      targetParentId: null,
    };
  }

  return {
    kind: 'target-folder' as const,
    identityKey: `target-unresolved:${group.key}`,
    targetLabel: unresolvedTargetLabel,
    targetParentId: null,
  };
};

const buildSuggestionBuckets = (
  groups: SuggestionGroup[],
  folderOptions: Array<{ id: string; title: string; groupTitle: string; path: string }>
): SuggestionBucket[] => {
  const buckets = new Map<string, SuggestionBucket>();

  for (const group of groups) {
    const meta = getGroupTargetMeta(group, folderOptions);
    const bucketKey = meta.identityKey;
    const current = buckets.get(bucketKey);

    if (current) {
      current.hasMoveEntries = current.hasMoveEntries || group.entries.some((entry) => entry.type === 'move');
      current.entries.push(group);
      continue;
    }

    buckets.set(bucketKey, {
      key: bucketKey,
      targetLabel: getBucketDisplayLabel(meta.kind, bucketKey, meta.targetParentId, meta.targetLabel, folderOptions),
      targetParentId: meta.targetParentId,
      kind: meta.kind,
      hasMoveEntries: group.entries.some((entry) => entry.type === 'move'),
      entries: [group],
    });
  }

  return Array.from(buckets.values());
};

export function ReviewSuggestionList({
  suggestions,
  scopeGroups,
  onToggle,
  onToggleGroup,
  onTargetFolderChange,
}: {
  suggestions: ActionableSuggestion[];
  scopeGroups: ReviewScopeGroup[];
  onToggle: (suggestionId: string, selected: boolean) => void;
  onToggleGroup: (suggestionIds: string[], selected: boolean) => void;
  onTargetFolderChange: (suggestionId: string, payload: { parentId: string; parentTitle: string }) => void;
}) {
  const folderOptions = flattenFolders(scopeGroups);
  const groupedSuggestions = groupSuggestions(suggestions, folderOptions);
  const suggestionBuckets = buildSuggestionBuckets(groupedSuggestions, folderOptions);

  if (suggestions.length === 0) {
    return <div className="px-3 py-3 text-sm text-muted-foreground">建议已经生成，但当前范围没有发现需要整理的书签。</div>;
  }

  return (
    <div className="divide-y divide-border/70 bg-card">
      {suggestionBuckets.map((bucket, bucketIndex) => (
        <div key={bucket.key} data-bucket-kind={bucket.kind} data-bucket-key={bucket.key}>
          <details className="group relative bg-card" open={bucketIndex === 0}>
            <summary className="flex min-w-0 cursor-pointer list-none items-center gap-2.5 px-2.5 py-2.5 pr-16 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              <div className="min-w-0 flex-1">
                {bucket.kind === 'delete' || bucket.kind === 'rename' ? (
                  <div className="text-sm font-semibold leading-5 text-foreground">{bucket.kind === 'delete' ? '删除项' : '重命名'}</div>
                ) : (
                  <div className="flex min-w-0 items-center gap-2 text-sm leading-5">
                    <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">目标文件夹</span>
                    <span className="truncate font-semibold text-foreground">{getShortTargetLabel(bucket.targetLabel)}</span>
                  </div>
                )}
              </div>
            </summary>
            {bucket.kind === 'target-folder' && bucket.hasMoveEntries ? (
              <div className="absolute right-2.5 top-2.5 z-10">
                <Select
                  value={bucket.targetParentId ?? ''}
                  onValueChange={(value) => handleBucketTargetFolderChange(bucket, value, folderOptions, onTargetFolderChange)}
                >
                  <SelectTrigger aria-label={`修改${getShortTargetLabel(bucket.targetLabel)}目标文件夹`} data-hide-chevron className="h-7 w-7 rounded-md border-0 bg-transparent px-0 text-primary shadow-none ring-0 [&>svg]:text-primary">
                    <Fragment><FolderInput className="h-4 w-4" /></Fragment>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {folderOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.path}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="border-t border-border/70 px-2 pb-2">
              {bucket.entries.map((group) => {
                const weakUrlLabel = getWeakUrlLabel(group.sourceUrl);
                const renameEntry = group.entries.find((entry) => entry.type === 'rename' && entry.newName);

                return (
                  <div key={group.key} className="flex items-start gap-2.5 rounded-xl px-1 py-2 first:pt-2 last:pb-0 [&+&]:border-t [&+&]:border-border/60">
                    <button
                      type="button"
                      className="mt-1"
                      onClick={() => onToggleGroup(group.entries.map((entry) => entry.id), !group.selected)}
                      aria-label={group.selected ? '取消执行建议' : '选中执行建议'}
                    >
                      <span className={checkboxClassName({ checked: group.selected })}>
                        <Check className="h-3 w-3" />
                      </span>
                    </button>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => onToggleGroup(group.entries.map((entry) => entry.id), !group.selected)}
                          aria-label={group.selected ? '取消执行建议' : '选中执行建议'}
                        >
                          <div className="text-sm font-semibold leading-5 text-foreground break-words line-clamp-2">{group.sourceTitle}</div>
                        </button>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                           {group.entries.map((entry) => {
                             const typeMeta = suggestionTypeMeta[entry.type];
                             const TypeIcon = typeMeta.icon;
                             return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() => onToggle(entry.id, !entry.selected)}
                                aria-label={`切换${typeMeta.label}建议执行状态`}
                                className={cn(
                                 'inline-flex h-6 items-center rounded-full border px-2 text-[10px] font-semibold transition-colors',
                                  entry.selected
                                    ? entry.type === 'delete'
                                      ? 'border-transparent bg-warning/12 text-warning'
                                      : entry.type === 'create_folder'
                                        ? 'border-transparent bg-amber-100 text-amber-700'
                                        : 'border-transparent bg-primary/10 text-primary'
                                    : 'border-transparent bg-muted/60 text-muted-foreground'
                                )}
                              >
                                <TypeIcon className="mr-1 h-3 w-3" />
                                {typeMeta.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {renameEntry?.newName ? (
                        <button
                          type="button"
                          className="block w-full text-left text-xs leading-5 text-muted-foreground"
                          onClick={() => onToggleGroup(group.entries.map((entry) => entry.id), !group.selected)}
                          aria-label={group.selected ? '取消执行建议' : '选中执行建议'}
                        >
                          {renameEntry.sourceTitle}
                        </button>
                      ) : null}

                      <div className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-primary">
                        <span className="truncate">{weakUrlLabel}</span>
                        <a
                          href={group.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`打开 ${weakUrlLabel}`}
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-primary transition-colors hover:text-primary/85"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {group.entries.some((entry) => entry.status !== 'pending') ? (
                          <span>
                            状态：
                            {group.entries.some((entry) => entry.status === 'failed')
                              ? '失败'
                              : group.entries.every((entry) => entry.status === 'applied')
                                ? '已执行'
                                : group.entries.some((entry) => entry.status === 'skipped')
                                  ? '已跳过'
                                  : '待处理'}
                          </span>
                        ) : null}
                      </div>

                      {group.entries.find((entry) => entry.errorMessage) ? <div className="text-xs text-destructive">{group.entries.find((entry) => entry.errorMessage)?.errorMessage}</div> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </div>
      ))}
    </div>
  );
}
