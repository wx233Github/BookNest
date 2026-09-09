import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  icon: Icon,
  color,
  dot,
  small,
  helper,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  color?: string;
  dot?: string;
  small?: boolean;
  helper?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{label}</span>
        <Icon className={cn('h-4 w-4 text-muted-foreground/70', color)} />
      </div>
      <div className={cn('font-semibold text-card-foreground', small ? 'text-sm' : 'text-base')}>
        {dot ? (
          <span className={cn('inline-flex items-center gap-2 text-sm font-semibold', color)}>
            <span className={cn('h-2 w-2 rounded-full', dot)} />
            {value}
          </span>
        ) : (
          value
        )}
      </div>
      {helper ? <div className="mt-1 text-[11px] font-medium text-muted-foreground">{helper}</div> : null}
    </div>
  );
}
