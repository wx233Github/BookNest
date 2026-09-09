import { cn } from '@/lib/utils';
import type { ReviewRuntimeCardState } from '@/lib/review-runtime-card-state';

export function ReviewRuntimeCompactCard({
  state,
  className,
}: {
  state: ReviewRuntimeCardState;
  className?: string;
}) {
  const normalizedPercent = Math.min(100, Math.max(0, state.percent));

  return (
    <div className={cn('bg-transparent p-0 shadow-none', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-0.5">
          <div className="text-sm font-semibold text-foreground">{state.title}</div>
        </div>
        <div className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{state.statusLabel}</div>
      </div>
      <div className="mt-3 min-h-[92px] space-y-3">
        <div className={cn('flex items-center gap-3 text-xs text-muted-foreground', state.progressLabel ? 'justify-between' : 'justify-end')}>
          {state.progressLabel ? <span>{state.progressLabel}</span> : null}
          <span>{normalizedPercent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted/90">
          <div className="h-2 rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${normalizedPercent}%` }} />
        </div>
        <div className="border-t border-border/50 pt-3">
          <div className="min-h-[20px] text-xs leading-5 text-muted-foreground">
            {state.summaryText ? <span>{state.summaryText}</span> : null}
            {state.summaryText && state.summaryHighlight ? <span className="mx-1">·</span> : null}
            {state.summaryHighlight ? <span className="font-semibold text-primary">{state.summaryHighlight}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
