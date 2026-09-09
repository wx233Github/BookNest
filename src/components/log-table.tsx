import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export function LogRow({
  time,
  message,
  action,
  level,
}: {
  time: string;
  message: string;
  action?: string;
  level?: 'info' | 'warning' | 'error';
}) {
  const levelMeta =
    level === 'warning'
      ? { label: '警告', variant: 'warning' as const }
      : level === 'error'
        ? { label: '错误', variant: 'destructive' as const }
        : level === 'info'
          ? { label: '信息', variant: 'info' as const }
          : null;

  return (
    <TableRow>
      <TableCell className="text-muted-foreground">{time}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          {levelMeta ? <Badge variant={levelMeta.variant}>{levelMeta.label}</Badge> : null}
          <span>{message}</span>
        </div>
      </TableCell>
      <TableCell className="text-right text-muted-foreground">{action ?? '-'}</TableCell>
    </TableRow>
  );
}

export function LogTable({
  children,
  className,
  headers = ['时间', '事件', '详情'],
}: React.HTMLAttributes<HTMLDivElement> & { headers?: [string, string, string] }) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-border', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{headers[0]}</TableHead>
            <TableHead>{headers[1]}</TableHead>
            <TableHead className="text-right">{headers[2]}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}
