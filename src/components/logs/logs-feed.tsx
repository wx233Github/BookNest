import { Separator } from '@/components/ui/separator';
import type { OptionsLogGroup } from '@/lib/view-models';
import { LogFeedItem } from './log-feed-item';
import { LogEmptyState } from './log-empty-state';

export function LogsFeed({
  groups,
  emptyMessage,
}: {
  groups: OptionsLogGroup[];
  emptyMessage: string;
}) {
  if (!groups.length) {
    return <LogEmptyState message={emptyMessage} />;
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} className="space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{group.label}</div>
            <Separator className="flex-1" />
          </div>
          <div className="space-y-3">
            {group.items.map((item, index) => (
              <LogFeedItem
                key={item.id}
                item={item}
                isLast={index === group.items.length - 1}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
