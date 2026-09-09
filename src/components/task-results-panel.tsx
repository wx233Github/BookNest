import { AlertTriangle, Check, ExternalLink, Files, SearchCheck } from 'lucide-react';
import type { TaskResultsState } from '@/core/types/task-results';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/section-card';
import { extensionApi } from '@/lib/extension';
import { cn } from '@/lib/utils';
import { formatTime } from '@/lib/utils';

type BrokenItem = NonNullable<TaskResultsState['brokenLinks']>['items'][number];

const getBrokenStatusLabel = (item: BrokenItem) => {
  if (item.statusCode === 403 || item.status === 'forbidden') {
    return '403 拒绝访问';
  }

  if (item.statusCode === 401 || item.status === 'unauthorized') {
    return '401 未授权';
  }

  if (item.statusCode && item.status === 'server_error') {
    return `${item.statusCode} 服务器异常`;
  }

  if (item.status === 'timeout') {
    return '请求超时';
  }

  if (item.status === 'network_error') {
    return '网络错误';
  }

  if (item.statusCode) {
    return String(item.statusCode);
  }

  return item.status;
};

const getBrokenDetailMessage = (item: BrokenItem) => {
  if (item.status === 'network_error') {
    return '当前环境无法访问该站点，可能是网络限制、登录态失效或站点临时阻断。';
  }

  if (item.status === 'forbidden' || item.statusCode === 403) {
    return '站点拒绝访问，常见于需要登录、权限受限或防护拦截。';
  }

  if (item.status === 'timeout') {
    return '请求超时，可能是站点响应较慢或当前网络不稳定。';
  }

  if (item.status === 'server_error') {
    return '服务器返回异常响应，建议稍后重试确认是否为临时故障。';
  }

  return item.message;
};

const checkboxClassName = ({ checked = false }: { checked?: boolean }) =>
  cn(
    'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
    checked ? 'border-primary bg-primary text-primary-foreground' : 'border-slate-300 bg-background text-transparent'
  );

const sectionClassName = (embedded: boolean) => cn(embedded ? 'space-y-2' : 'space-y-3 rounded-xl border border-border bg-card p-4');

const statusBadgeClassName = 'h-7 rounded-full px-2.5 text-[11px] font-semibold';

const formatDateAdded = (value: number | null) => (typeof value === 'number' ? formatTime(value) : '时间未知');

const ensureArray = <T,>(value: T[] | null | undefined) => (Array.isArray(value) ? value : []);

const isOpenableUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const normalizeDuplicateSelectionItems = <T extends { dateAdded: number | null; selected: boolean }>(items: T[]) => {
  if (items.length === 0) {
    return items;
  }

  const selectedItems = items.filter((item) => item.selected);
  const keeper = selectedItems.length === 1
    ? selectedItems[0]
    : [...items].sort((left, right) => {
        const leftTime = typeof left.dateAdded === 'number' ? left.dateAdded : Number.POSITIVE_INFINITY;
        const rightTime = typeof right.dateAdded === 'number' ? right.dateAdded : Number.POSITIVE_INFINITY;
        return leftTime - rightTime;
      })[0] ?? items[0];

  return items.map((item) => ({
    ...item,
    selected: item === keeper,
  }));
};

const groupBrokenItemsByStatus = (items: BrokenItem[]) => {
  const groups = new Map<string, BrokenItem[]>();
  for (const item of items) {
    const label = getBrokenStatusLabel(item);
    if (!groups.has(label)) {
      groups.set(label, []);
    }
    groups.get(label)!.push(item);
  }

  return Array.from(groups.entries()).map(([label, groupedItems]) => ({
    label,
    description: getBrokenDetailMessage(groupedItems[0]),
    items: groupedItems,
  }));
};

const renderBrokenGroupLabel = (label: string) => {
  const match = label.match(/^(\d{3})(\s+.+)$/);
  if (!match) {
    return <div className="text-sm font-semibold leading-5 text-foreground/85">{label}</div>;
  }

  return (
    <div className="text-sm font-semibold leading-5">
      <span className="text-warning">{match[1]}</span>
      <span className="text-foreground/85">{match[2]}</span>
    </div>
  );
};

export function BrokenLinksResultsSection({
  result,
  embedded = false,
  compact: _compact = false,
  onSelectionChange,
}: {
  result: NonNullable<TaskResultsState['brokenLinks']>;
  embedded?: boolean;
  compact?: boolean;
  onSelectionChange?: (selectedIds: string[]) => void;
}) {
  const brokenItems = ensureArray(result.items);
  const groupedBrokenItems = groupBrokenItemsByStatus(brokenItems);
  const handleOpenUrl = async (url: string) => {
    if (!isOpenableUrl(url)) {
      return;
    }

    try {
      await extensionApi.openExternalUrl(url);
    } catch (error) {
      console.warn('[TaskResultsPanel] 打开外链失败:', error);
    }
  };

  const handleToggle = (itemId: string) => {
    if (!onSelectionChange) return;
    const selectedIds = brokenItems.filter((item) => item.selected).map((item) => item.id);
    const nextSelectedIds = selectedIds.includes(itemId) ? selectedIds.filter((id) => id !== itemId) : [...selectedIds, itemId];
    onSelectionChange(nextSelectedIds);
  };

  return (
    <div className={sectionClassName(embedded)}>
      <div className="flex items-center justify-between gap-3 border-b border-border/35 pb-1">
        <div className="flex w-full items-center gap-2 text-left sm:w-auto">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          <div className="min-w-0 flex-1 text-left">
            <div className="text-base font-semibold leading-6 text-foreground">失效链接</div>
          </div>
        </div>
        <Badge variant={result.flagged > 0 ? 'warning' : 'success'} className="h-6 rounded-full px-2 text-[11px] whitespace-nowrap">
          {result.flagged} 条
        </Badge>
      </div>

      <div className="space-y-1.5">
        {brokenItems.length === 0 ? (
          <div className="px-3 py-3 text-sm text-muted-foreground">
            本次检查未发现异常链接。
          </div>
        ) : (
          groupedBrokenItems.map((group) => (
              <div key={group.label} className="space-y-1">
                <div className="px-1">
                  <div className="min-w-0">{renderBrokenGroupLabel(group.label)}</div>
                </div>
                <div className="divide-y divide-border/45 rounded-md border border-border/45 bg-card">
                  {group.items.map((item) => (
                    <div key={`${item.id}-${item.url}`} className="flex min-h-11 items-start gap-2 px-2 py-1.5">
                     <button type="button" className="mt-0.5" onClick={() => handleToggle(item.id)} aria-label={item.selected ? '取消确认异常链接' : '确认异常链接'}>
                      <span className={checkboxClassName({ checked: item.selected })}>
                        <Check className="h-3 w-3" />
                      </span>
                    </button>
                    <div
                       className="min-w-0 flex-1 cursor-pointer space-y-0.5"
                       role="button"
                      tabIndex={0}
                      onClick={() => handleToggle(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleToggle(item.id);
                        }
                      }}
                    >
                       <div className="min-w-0 text-sm font-semibold leading-5 text-foreground line-clamp-1">{item.title}</div>
                       <div className="flex items-center gap-2">
                         <div className="block max-w-full flex-1 truncate text-left text-xs text-muted-foreground">
                           {item.url}
                         </div>
                         {isOpenableUrl(item.url) ? (
                           <button
                             type="button"
                             className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/20 hover:text-foreground"
                             aria-label="打开链接"
                             onClick={(event) => {
                               event.stopPropagation();
                               void handleOpenUrl(item.url);
                             }}
                           >
                             <ExternalLink className="h-3.5 w-3.5" />
                           </button>
                         ) : null}
                       </div>
                       {getBrokenDetailMessage(item) !== group.description ? <div className="truncate text-xs text-muted-foreground/80">{getBrokenDetailMessage(item)}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function DuplicateBookmarksResultsSection({
  result,
  embedded = false,
  compact: _compact = false,
  onSelectionChange,
}: {
  result: NonNullable<TaskResultsState['duplicateBookmarks']>;
  embedded?: boolean;
  compact?: boolean;
  onSelectionChange?: (selectedIds: string[]) => void;
}) {
  const normalizedGroups = ensureArray(result.items).map((group) => ({
    ...group,
    items: normalizeDuplicateSelectionItems(ensureArray(group.items)),
  }));

  const handleToggle = (groupId: string, itemId: string) => {
    if (!onSelectionChange) return;

    const group = normalizedGroups.find((item) => item.id === groupId);
    if (!group) return;

    const target = group.items.find((item) => item.id === itemId);
    if (!target || target.selected) {
      return;
    }

    const otherSelectedIds = normalizedGroups
      .filter((item) => item.id !== groupId)
      .flatMap((item) => item.items.filter((choice) => choice.selected).map((choice) => choice.id));

    onSelectionChange([...otherSelectedIds, itemId]);
  };

  return (
    <div className={sectionClassName(embedded)}>
      <div className="flex items-center justify-between gap-3 border-b border-border/35 pb-1">
        <div className="flex w-full items-center gap-2 text-left sm:w-auto">
          <SearchCheck className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 text-left">
            <div className="text-base font-semibold leading-6 text-foreground">重复书签</div>
          </div>
        </div>
        <Badge variant={result.groups > 0 ? 'warning' : 'success'} className="h-6 rounded-full px-2 text-[11px] whitespace-nowrap">
          {result.groups} 组 / {result.total} 项
        </Badge>
      </div>

      {result.items.length === 0 ? (
        <div className="px-3 py-3 text-sm text-muted-foreground">未发现重复书签。</div>
      ) : (
        <div className="overflow-hidden rounded-md border border-border/45 bg-card">
          {normalizedGroups.map((item) => (
            <details key={item.id} className="group px-2 py-1.5 first:pt-1.5 last:pb-1.5" open={normalizedGroups.length === 1}>
              <summary className="flex cursor-pointer list-none items-start gap-2 [&::-webkit-details-marker]:hidden">
                <span className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90">›</span>
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                   <div className="truncate text-sm font-semibold leading-5 text-foreground">{item.url}</div>
                  </div>
                <Badge variant="warning" className={statusBadgeClassName}>
                  x{item.count}
                </Badge>
              </div>
              </summary>

               <div className="mt-1 divide-y divide-border/45 rounded-md border border-border/45 bg-card">
                {item.items.map((choice) => (
                  <div
                    key={choice.id}
                    className={cn(
                       'flex min-h-11 items-start gap-2 px-2 py-1.5 transition-colors hover:bg-accent/15'
                    )}
                  >
                    <button
                      type="button"
                      className="mt-0.5"
                      onClick={() => handleToggle(item.id, choice.id)}
                      aria-label={choice.selected ? '当前保留书签' : '改为保留这条书签'}
                    >
                      <span className={checkboxClassName({ checked: choice.selected })}>
                        <Check className="h-3 w-3" />
                      </span>
                    </button>
                    <div
                      className="min-w-0 flex-1 cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggle(item.id, choice.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleToggle(item.id, choice.id);
                        }
                      }}
                    >
                       <div className="flex items-center gap-2">
                         <div className="line-clamp-1 text-sm font-semibold leading-5 text-foreground">{choice.title}</div>
                        {choice.selected ? (
                          <Badge variant="success" className="h-6 rounded-full px-2 text-[11px] font-semibold">
                            当前保留
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{choice.parentTitle}</span>
                        <span>{formatDateAdded(choice.dateAdded)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              </details>
          ))}
        </div>
      )}
    </div>
  );
}

export function TaskResultsPanel({
  results,
  embedded = false,
  compact = false,
}: {
  results: TaskResultsState;
  embedded?: boolean;
  compact?: boolean;
}) {
  const hasResults = Boolean(results.brokenLinks || results.duplicateBookmarks);

  if (!hasResults) {
    return (
      <SectionCard>
        <div className="text-base font-semibold text-foreground">最近检查结果</div>
        <div className="mt-2 text-sm text-muted-foreground">暂时还没有检查结果。请先进入工作区，选择范围后发起一次失效链接或重复书签检查。</div>
      </SectionCard>
    );
  }

  const wrapperClassName = cn(embedded ? 'space-y-4' : 'space-y-5 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm');

  return (
    <div className={wrapperClassName}>
      {!embedded ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-base font-semibold text-foreground">最近检查结果</div>
            <div className="mt-1 text-sm text-muted-foreground">这里只展示最近一次失效链接检查和重复书签检查结果。</div>
          </div>
        </div>
      ) : null}

      {results.brokenLinks ? <BrokenLinksResultsSection result={results.brokenLinks} embedded={embedded} compact={compact} /> : null}

      {results.duplicateBookmarks ? <DuplicateBookmarksResultsSection result={results.duplicateBookmarks} embedded={embedded} compact={compact} /> : null}

      {!embedded ? (
        <div className="rounded-xl border border-border bg-primary/5 p-4 text-sm text-primary">
          <div className="flex items-center gap-2 font-semibold">
            <Files className="h-4 w-4" /> 提示
          </div>
          <div className="mt-2 text-muted-foreground">
            如果你想继续处理这些结果，可以直接返回选择视图勾选“整理书签”继续执行。
          </div>
        </div>
      ) : null}
    </div>
  );
}
