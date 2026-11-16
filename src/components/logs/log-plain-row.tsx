import { cn } from '@/lib/utils';
import type { OptionsLogPresentation } from '@/lib/view-models';

const stripeClassByLevel = {
  error: 'bg-destructive',
  warning: 'bg-warning',
  info: 'bg-border',
} as const;

/**
 * 通栏列表中的单条日志：左侧级别色条 + 单行消息 + 「时间 · 级别」小字。
 * 消息过长时按单行省略，点开条目展开全文（原生 details，无需额外状态）。
 */
export function LogPlainRow({ item }: { item: OptionsLogPresentation }) {
  return (
    <details className="group border-b border-border/50 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-stretch gap-2.5 px-3 py-2.5 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
        <span className={cn('w-[3px] shrink-0 rounded-full', stripeClassByLevel[item.level])} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium leading-5 text-foreground" title={item.rawMessage}>
            {item.title}
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] leading-4 text-muted-foreground">
            {item.absoluteTime} · {item.badge.label}
          </div>
        </div>
      </summary>
      <div className="whitespace-pre-wrap break-words px-3 pb-2.5 pl-[22px] text-[12px] leading-5 text-muted-foreground">
        {item.rawMessage}
      </div>
    </details>
  );
}
