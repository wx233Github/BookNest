import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

export function ActivityItem({
  title,
  time,
  badge,
  detail,
  variant = 'card',
}: {
  title: string;
  time: string;
  badge: React.ReactNode;
  /** 完整原始消息：标题被单行截断时可点开查看全文 */
  detail?: string;
  /** card：独立卡片；joined：并入整块列表，仅靠外层分隔线区分 */
  variant?: 'card' | 'joined';
}) {
  const detailText = detail?.trim();
  const hasDetail = Boolean(detailText && (detailText.includes('\n') || detailText.length > 40));
  const joined = variant === 'joined';

  const rowClass = 'flex cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden';

  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-card-foreground" title={title}>
          {title}
        </div>
        <div className="mt-0.5 truncate text-xs font-medium text-muted-foreground">{time}</div>
      </div>
      <div className="shrink-0 whitespace-nowrap">{badge}</div>
    </>
  );

  if (!hasDetail) {
    return joined ? (
      <div className={rowClass}>{content}</div>
    ) : (
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
        {content}
      </div>
    );
  }

  return (
    <details className={cn('group', !joined && 'rounded-xl border border-border bg-card shadow-sm')}>
      <summary className={rowClass}>
        {content}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="whitespace-pre-wrap break-words border-t border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground">
        {detailText}
      </div>
    </details>
  );
}
