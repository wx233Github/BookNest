import { cn } from '@/lib/utils';
import { brand } from '@/lib/app-config';

function ShelvoMark({ compact }: { compact: boolean }) {
  const size = compact ? 28 : 34;
  const radius = compact ? 8 : 10;

  return (
    <svg width={size} height={size} viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="32" height="32" rx={radius} fill="#F8FAFC" />
      <rect x="12.5" y="14" width="17" height="4.5" rx="2.2" fill="#0F172A" />
      <rect x="12.5" y="19.5" width="13.5" height="4.5" rx="2.2" fill="#334155" />
      <rect x="12.5" y="25" width="17" height="4.5" rx="2.2" fill="#93C5FD" />
    </svg>
  );
}

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex items-center justify-center rounded-xl border border-border/80 bg-card shadow-sm', compact ? 'h-7 w-7' : 'h-8 w-8')}>
        <ShelvoMark compact={compact} />
      </div>
      <div className="leading-tight">
        <div className={cn('font-semibold text-foreground', compact ? 'text-sm' : 'text-sm')}>{brand.name}</div>
        <div className={cn('font-medium text-muted-foreground', compact ? 'text-xs' : 'text-xs')}>{compact ? brand.compactTagline : brand.tagline}</div>
      </div>
    </div>
  );
}
