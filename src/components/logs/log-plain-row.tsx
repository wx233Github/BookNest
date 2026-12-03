import { cn } from '@/lib/utils';
import type { OptionsLogPresentation } from '@/lib/view-models';

const stripeClassByLevel = {
  error: 'bg-destructive',
  warning: 'bg-warning',
  info: 'bg-border',
} as const;

/** 与标题同一条左边界：卡片左边距 12px + 色条 3px + 间距 10px */
const TITLE_INDENT = 'pl-[25px]';

/**
 * 通栏列表中的单条日志：左侧级别色条 + 单行消息 + 只有时分的时钟。
 * 日期在分组头里，行内不再重复；级别也只靠色条表达，屏幕上读一遍就够。
 * 消息过长时单行省略，点开条目展开全文（原生 details，无需额外状态）。
 */
export function LogPlainRow({ item }: { item: OptionsLogPresentation }) {
  return (
    <details className="group border-b border-border/50 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-stretch gap-2.5 px-3 py-2.5 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
        <span className={cn('w-[3px] shrink-0 rounded-full', stripeClassByLevel[item.level])} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium leading-5 text-foreground" title={item.rawMessage}>
            {item.segments.map((segment, index) =>
              segment.hit ? (
                <mark key={index} className="rounded-sm bg-warning/30 px-0.5 text-foreground">
                  {segment.text}
                </mark>
              ) : (
                <span key={index}>{segment.text}</span>
              )
            )}
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] leading-4 text-muted-foreground">
            {/* 级别对读屏仍可见，视觉上已经由色条表达 */}
            <span className="sr-only">{item.levelLabel}</span>
            {item.absoluteTime}
          </div>
        </div>
      </summary>
      {/* 展开区给一层浅底：不加的话展开的文字和下一行连成一片，看不出属于哪一条 */}
      <div className={cn('whitespace-pre-wrap break-words border-t border-border/40 bg-muted/30 px-3 pb-2.5 pt-2 text-[12px] leading-5 text-muted-foreground', TITLE_INDENT)}>
        {item.detail || item.rawMessage}
      </div>
    </details>
  );
}
