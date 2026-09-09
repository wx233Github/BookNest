import { Check, ChevronRight, FolderOpen, Minus } from 'lucide-react';
import type { ReviewScopeGroup, ReviewScopeLoadState } from '@/lib/review-workspace-types';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const checkboxClassName = ({ checked = false, indeterminate = false, hoverable = false }: { checked?: boolean; indeterminate?: boolean; hoverable?: boolean }) =>
  cn(
    'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
    checked
          ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_0_1px_rgba(79,111,255,0.12)]'
      : indeterminate
        ? 'border-primary/70 bg-primary/18 text-primary shadow-[0_0_0_1px_rgba(79,111,255,0.08)]'
        : hoverable
          ? 'border-slate-300 bg-background text-transparent group-hover:border-primary/55 group-hover:bg-primary/[0.06]'
          : 'border-slate-300 bg-background text-transparent'
  );

export function ReviewScopePicker({
  groups,
  selectedIds,
  onChange,
  state,
  onRetry,
  variant = 'default',
}: {
  groups: ReviewScopeGroup[];
  selectedIds: string[];
  onChange: (next: string[]) => void;
  state: ReviewScopeLoadState;
  onRetry?: () => void;
  variant?: 'default' | 'd';
}) {
  if (state === 'loading') {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="border-b border-border/70 pb-3 last:border-b-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-52" />
              </div>
              <Skeleton className="h-6 w-12 rounded-full" />
            </div>
            <div className="mt-3 space-y-2">
              <Skeleton className="h-11 w-full rounded-md" />
              <div className="space-y-2 pl-6">
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-11/12 rounded-md" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-destructive/25 bg-destructive/5 p-5">
        <div className="text-sm font-semibold text-destructive">加载处理范围失败</div>
        <div className="mt-1 text-sm leading-relaxed text-muted-foreground">暂时无法读取一级书签分组，请重试一次。</div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex h-9 items-center rounded-lg border border-destructive/30 px-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
          >
            重新加载范围
          </button>
        ) : null}
      </div>
    );
  }

  if (state === 'empty') {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-5 text-sm leading-relaxed text-muted-foreground">
        当前没有可供选择的一级书签范围。请先在书签栏、其他书签或移动书签下创建根节点或一级文件夹。
      </div>
    );
  }

  const selectedSet = new Set(selectedIds);
  const childSelectedRowClassName = 'bg-slate-50 text-foreground';

  const childIdsByRoot = new Map(
    groups
      .map((group) => {
        const rootOption = group.options.find((item) => item.type === 'root');
        if (!rootOption) return null;
        return [
          rootOption.id,
          group.options.filter((item) => item.parentId === rootOption.id).map((item) => item.id),
        ] as const;
      })
      .filter((entry): entry is readonly [string, string[]] => Boolean(entry))
  );

  const toggleRoot = (group: ReviewScopeGroup, rootId: string) => {
    const childIds = group.options.filter((item) => item.parentId === rootId).map((item) => item.id);
    const next = new Set(selectedSet);

    if (next.has(rootId)) {
      next.delete(rootId);
      childIds.forEach((id) => next.delete(id));
    } else {
      next.add(rootId);
      childIds.forEach((id) => next.delete(id));
    }

    onChange(Array.from(next));
  };

  const toggleChild = (_group: ReviewScopeGroup, rootId: string, childId: string) => {
    onChange(resolveScopeSelectionAfterChildToggle({
      selectedIds,
      rootId,
      childId,
      siblingChildIds: childIdsByRoot.get(rootId) ?? [],
    }));
  };

  return (
    <div className={variant === 'd' ? 'space-y-1.5 px-3 py-3' : 'divide-y divide-border/60'}>
      {groups.map((group) => {
        const rootOption = group.options.find((item) => item.type === 'root');
        if (!rootOption) return null;

        const childOptions = group.options.filter((item) => item.parentId === rootOption.id);
        const selectedChildren = childOptions.filter((item) => selectedSet.has(item.id)).length;
        const rootSelected = selectedSet.has(rootOption.id);
        const rootIndeterminate = !rootSelected && selectedChildren > 0;

        if (variant === 'd') {
          const rootRowClassName = rootSelected
            ? 'bg-blue-50 text-blue-700'
            : rootIndeterminate
              ? 'bg-slate-50 text-foreground'
              : 'bg-white';

          return (
            <section key={group.id} className="space-y-1.5">
              <button
                type="button"
                onClick={() => toggleRoot(group, rootOption.id)}
                className={cn(
                  'group flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors',
                  rootRowClassName
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FolderOpen className={cn('h-4 w-4 shrink-0', rootSelected ? 'text-blue-500' : 'text-muted-foreground')} />
                  <span className="truncate text-sm font-semibold leading-5 text-foreground">{rootOption.title}</span>
                </div>
                <div className={checkboxClassName({ checked: rootSelected, indeterminate: rootIndeterminate, hoverable: true })}>
                  {rootSelected ? <Check className="h-2.5 w-2.5" /> : rootIndeterminate ? <Minus className="h-2.5 w-2.5" /> : null}
                </div>
              </button>

              {childOptions.length > 0 ? (
                <div className="ml-5 space-y-1.5 border-l border-border/60 py-1.5 pl-4 pr-1">
                  {childOptions.map((item) => {
                    const selected = selectedSet.has(item.id);
                    const inherited = rootSelected;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleChild(group, rootOption.id, item.id)}
                        className={cn(
                          'group flex min-h-10 w-full items-center justify-between rounded-md px-3 text-left transition-colors',
                          selected ? childSelectedRowClassName : inherited ? 'bg-slate-50' : 'bg-white'
                        )}
                      >
                      <div className="flex min-w-0 items-center gap-2">
                          <ChevronRight className={cn('h-3.5 w-3.5 shrink-0', selected || inherited ? 'text-slate-500' : 'text-slate-300')} />
                          <span className={cn('truncate text-sm font-medium leading-5', inherited && !selected ? 'text-foreground/75' : 'text-foreground')}>{item.title}</span>
                        </div>
                        <div className={checkboxClassName({ checked: selected || inherited, indeterminate: false, hoverable: true })}>
                          {selected || inherited ? <Check className="h-2.5 w-2.5" /> : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        }

        return (
          <section key={group.id} className="first:pt-0 last:pb-0">
            <div>
              <button
                type="button"
                onClick={() => toggleRoot(group, rootOption.id)}
                className={cn('group flex min-h-10 w-full items-center justify-between px-3 py-1 text-left transition-colors')}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold leading-5 text-foreground">{rootOption.title}</span>
                  </div>
                </div>
                <div className={checkboxClassName({ checked: rootSelected, indeterminate: rootIndeterminate, hoverable: true })}>
                  {rootSelected ? <Check className="h-2.5 w-2.5" /> : rootIndeterminate ? <Minus className="h-2.5 w-2.5" /> : null}
                </div>
              </button>

              {childOptions.length > 0 ? (
                <div className="divide-y divide-border/45 pl-4">
                  {childOptions.map((item) => {
                    const selected = selectedSet.has(item.id);
                    const inherited = rootSelected;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleChild(group, rootOption.id, item.id)}
                        className={cn('group flex min-h-10 w-full items-center justify-between px-3 py-1 text-left transition-colors')}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                           <span className={cn('truncate text-sm font-medium leading-5', inherited && !selected ? 'text-foreground/75' : 'text-foreground')}>{item.title}</span>
                        </div>
                        <div className={checkboxClassName({ checked: selected || inherited, indeterminate: false, hoverable: true })}>
                          {selected || inherited ? <Check className="h-2.5 w-2.5" /> : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function resolveScopeSelectionAfterChildToggle({
  selectedIds,
  rootId,
  childId,
  siblingChildIds = [],
}: {
  selectedIds: string[];
  rootId: string;
  childId: string;
  siblingChildIds?: string[];
}) {
  const next = new Set(selectedIds);
  const rootSelected = next.has(rootId);

  if (rootSelected) {
    next.delete(rootId);
    siblingChildIds.forEach((id) => next.add(id));
    return Array.from(next);
  }

  if (next.has(childId)) {
    next.delete(childId);
    return Array.from(next);
  }

  next.add(childId);
  return Array.from(next);
}
