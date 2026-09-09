export function LogEmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-12 text-center">
      <div className="text-sm font-medium text-foreground">暂无可展示的日志</div>
      <div className="mt-2 text-sm text-muted-foreground">{message}</div>
    </div>
  );
}
