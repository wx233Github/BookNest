export function ActivityItem({
  title,
  time,
  badge,
}: {
  title: string;
  time: string;
  badge: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div>
        <div className="text-sm font-semibold text-card-foreground">{title}</div>
        <div className="text-xs font-medium text-muted-foreground">{time}</div>
      </div>
      {badge}
    </div>
  );
}
