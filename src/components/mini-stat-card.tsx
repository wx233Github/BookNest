export function MiniStatCard({
  label,
  value,
  helper,
  icon: Icon,
}: {
  label: string;
  value: string;
  helper?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground/70" />
      </div>
      <div className="text-base font-semibold text-card-foreground">{value}</div>
      {helper ? <div className="mt-1 text-xs font-medium text-muted-foreground">{helper}</div> : null}
    </div>
  );
}
