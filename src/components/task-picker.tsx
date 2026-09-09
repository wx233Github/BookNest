import { AlertTriangle, CheckSquare, Files, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type TaskPickerSelection = {
  brokenLinks: boolean;
  duplicateBookmarks: boolean;
  organizeBookmarks: boolean;
};

const taskCards = [
  {
    key: 'brokenLinks',
    title: '检测失效链接',
    description: '检查当前范围内全部书签链接的可访问性，并给出异常结果清单。',
    icon: AlertTriangle,
  },
  {
    key: 'duplicateBookmarks',
    title: '检测重复书签',
    description: '扫描重复 URL，整理出重复组数与重复项摘要。',
    icon: CheckSquare,
  },
  {
    key: 'organizeBookmarks',
    title: '整理书签',
    description: '进入整理工作台，继续完成范围锁定、去重分析与建议生成。',
    icon: Files,
  },
] as const;

export function TaskPicker({
  value,
  onChange,
  onSubmit,
  onBack,
  loading,
}: {
  value: TaskPickerSelection;
  onChange: (next: TaskPickerSelection) => void;
  onSubmit: () => void;
  onBack: () => void;
  loading?: boolean;
}) {
  const selectedCount = Object.values(value).filter(Boolean).length;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3 shadow-sm">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-foreground">选择要执行的任务</div>
          <Badge variant="default">可单选 / 多选</Badge>
        </div>
        <div className="text-xs text-muted-foreground">先勾选要执行的检查或整理任务，再统一开始。</div>
      </div>

      <div className="space-y-2">
        {taskCards.map((task) => {
          const selected = value[task.key];
          const Icon = task.icon;

          return (
            <button
              key={task.key}
              type="button"
              onClick={() => onChange({ ...value, [task.key]: !selected })}
              className={cn(
                'flex w-full items-start gap-3 rounded-lg border px-3 py-3 text-left transition-colors',
                selected
                  ? 'border-primary bg-primary/5 shadow-sm'
                  : 'border-border bg-background hover:bg-accent/40'
              )}
            >
              <div
                className={cn(
                  'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-foreground">{task.title}</div>
                  <div
                    className={cn(
                      'mt-0.5 h-4 w-4 rounded border transition-colors',
                      selected ? 'border-primary bg-primary' : 'border-border bg-background'
                    )}
                  />
                </div>
                <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{task.description}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <Button variant="outline" className="h-9 rounded-lg" onClick={onBack} disabled={loading}>
          返回概览
        </Button>
        <Button className="h-9 rounded-lg" onClick={onSubmit} disabled={loading || selectedCount === 0}>
          <Sparkles className="h-4 w-4" /> 开始执行
        </Button>
      </div>
    </div>
  );
}
