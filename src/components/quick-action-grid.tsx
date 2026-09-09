import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

export function QuickActionGrid({
  actions,
  className,
}: {
  actions: Array<{ label: string; icon: React.ComponentType<{ className?: string }>; onClick: () => void; disabled?: boolean; loading?: boolean; title?: string }>;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      {actions.map((item) => (
        <Button
          key={item.label}
          onClick={item.onClick}
          variant="outline"
          size="sm"
          className={cn(
            'h-8 justify-center gap-2 rounded-md px-2 text-sm',
            item.disabled && !item.loading
              ? 'border border-muted-foreground/25 bg-muted/45 text-muted-foreground opacity-100 shadow-none hover:bg-muted/45 hover:text-muted-foreground'
              : undefined
          )}
          disabled={item.disabled || item.loading}
          title={item.title}
        >
          {item.loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          ) : (
            <item.icon className={cn('h-3.5 w-3.5', item.disabled && !item.loading ? 'text-muted-foreground/70' : 'text-muted-foreground')} />
          )}
          {item.label}
        </Button>
      ))}
    </div>
  );
}
