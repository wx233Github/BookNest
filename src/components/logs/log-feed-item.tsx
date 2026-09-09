import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { OptionsLogPresentation } from '@/lib/view-models';

export function LogFeedItem({
  item,
  isLast,
}: {
  item: OptionsLogPresentation;
  isLast: boolean;
}) {
  const timelineMeta =
    item.level === 'error'
      ? {
          wrapperClass: 'border-destructive bg-destructive text-destructive-foreground shadow-md',
          icon: CircleAlert,
          iconClass: 'h-3.5 w-3.5',
          railClass: 'bg-destructive/35',
          cardClass: 'border-destructive/35 bg-destructive/[0.08] shadow-[inset_3px_0_0_hsl(var(--destructive))]',
          titleClass: 'text-destructive',
          timeClass: 'text-destructive/90',
          excerptClass: 'text-destructive/90',
        }
      : item.level === 'warning'
        ? {
            wrapperClass: 'border-warning/80 bg-warning/18 text-warning shadow-sm',
            icon: TriangleAlert,
            iconClass: 'h-3 w-3',
            railClass: 'bg-warning/25',
            cardClass: 'border-warning/25 bg-warning/[0.03]',
            titleClass: 'text-foreground',
            timeClass: 'text-foreground/75',
            excerptClass: 'text-muted-foreground',
          }
        : {
            wrapperClass: 'border-primary/25 bg-primary/10 text-primary shadow-sm',
            icon: Info,
            iconClass: 'h-3 w-3',
            railClass: 'bg-border',
            cardClass: '',
            titleClass: 'text-foreground',
            timeClass: 'text-foreground/75',
            excerptClass: 'text-muted-foreground',
          };
  const TimelineIcon = timelineMeta.icon;

  return (
    <div className="relative pl-8">
      {!isLast ? <div className={cn('absolute left-[10px] top-6 bottom-[-12px] w-px', timelineMeta.railClass)} /> : null}
      <div className={`absolute left-0 top-3.5 flex h-5 w-5 items-center justify-center rounded-full border ${timelineMeta.wrapperClass}`}>
        <TimelineIcon className={timelineMeta.iconClass} />
      </div>
      <div className={cn('rounded-xl border border-border bg-card px-3.5 py-3', timelineMeta.cardClass)}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={item.badge.variant} className={item.badge.className}>{item.badge.label}</Badge>
              <div className={cn('min-w-0 flex-1 text-[15px] font-semibold leading-5', timelineMeta.titleClass)}>{item.title}</div>
              {item.count > 1 ? <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">x{item.count}</span> : null}
              <span className={cn('whitespace-nowrap text-sm font-semibold', timelineMeta.timeClass)}>{item.relativeTime}</span>
            </div>
            <div className={cn('mt-1.5 text-xs font-medium', timelineMeta.timeClass)}>{item.absoluteTime}</div>
            {item.excerpt ? <div className={cn('mt-1.5 line-clamp-1 text-sm leading-5', timelineMeta.excerptClass)}>{item.excerpt}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
