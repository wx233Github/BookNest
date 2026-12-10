import { cn } from '@/lib/utils';
import { brand } from '@/lib/app-config';

function BookNestMark({ compact }: { compact: boolean }) {
  const size = compact ? 28 : 34;
  const radius = compact ? 8 : 10;

  return (
    <svg width={size} height={size} viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="32" height="32" rx={radius} fill="#F8FAFC" />
      {/* 瑞士平面 · Swiss Grid：L 形黑框 + 红方格 + 45° 红三角 */}
      <g transform="translate(5 5)">
        <path d="M5 4H21V12H13V28H5V4Z" fill="#111827" />
        <path d="M16 15H27V28L16 15Z" fill="#DC2626" />
        <rect x="21" y="4" width="6" height="8" fill="#DC2626" />
      </g>
    </svg>
  );
}

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex items-center justify-center rounded-xl border border-border/80 bg-card shadow-sm', compact ? 'h-7 w-7' : 'h-8 w-8')}>
        <BookNestMark compact={compact} />
      </div>
      <div className="leading-tight">
        <div className={cn('font-semibold text-foreground', compact ? 'text-sm' : 'text-sm')}>{brand.name}</div>
        <div className={cn('font-medium text-muted-foreground', compact ? 'text-xs' : 'text-xs')}>{compact ? brand.compactTagline : brand.tagline}</div>
      </div>
    </div>
  );
}
