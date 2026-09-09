import { cn } from '@/lib/utils';

export function SectionCard({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <section
      className={cn('rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm', className)}
      {...props}
    />
  );
}
