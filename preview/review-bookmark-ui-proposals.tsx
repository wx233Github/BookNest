import React from 'react';
import { createRoot } from 'react-dom/client';
import { Square } from 'lucide-react';
import '@/styles.css';

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-[100dvh] overflow-hidden bg-muted font-sans text-foreground">
      <div className="mx-auto flex h-full max-w-[430px] flex-col gap-1.5 px-2.5 py-2">
        <header className="flex min-h-8 shrink-0 items-center justify-between gap-3">
          <div className="text-lg font-semibold leading-6 text-foreground">整理书签</div>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

function ProgressPanel({
  title,
  subtitle,
  rightLabel,
  bottomText,
}: {
  title: string;
  subtitle: string;
  rightLabel: string;
  bottomText: string;
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold leading-6 text-foreground">{title}</div>
          <div className="mt-1 text-sm leading-6 text-foreground">{subtitle}</div>
        </div>
        <div className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">运行中</div>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{rightLabel}</span>
        <span>50%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted/90">
        <div className="h-2 w-1/2 rounded-full bg-primary" />
      </div>
      <div className="mt-4 border-t border-border/50 pt-4 text-xs font-semibold leading-5 text-primary">{bottomText}</div>
    </div>
  );
}

function StageCard({
  code,
  title,
  progressTitle,
  progressSubtitle,
  rightLabel,
  bottomText,
  buttonLabel,
}: {
  code: string;
  title: string;
  progressTitle: string;
  progressSubtitle: string;
  rightLabel: string;
  bottomText: string;
  buttonLabel: string;
}) {
  return (
    <section className="space-y-4 rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="text-base font-semibold text-slate-950">{title}</div>
        <div className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">{code}</div>
      </div>
      <PageShell>
        <div className="flex h-full min-h-0 flex-col gap-2 px-0 py-0 sm:px-1">
          <div className="shrink-0">
            <div className="overflow-hidden rounded-xl border border-border/75 bg-card shadow-[0_-4px_14px_rgba(15,23,42,0.04)]">
              <div className="px-3 py-3">
                <ProgressPanel
                  title={progressTitle}
                  subtitle={progressSubtitle}
                  rightLabel={rightLabel}
                  bottomText={bottomText}
                />
              </div>
            </div>
          </div>
          <div className="mt-auto shrink-0 pb-[env(safe-area-inset-bottom)]">
            <button className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-base font-semibold text-primary-foreground shadow-[0_14px_28px_rgba(37,99,235,0.22)]">
              <Square className="h-4 w-4" />
              {buttonLabel}
            </button>
          </div>
        </div>
      </PageShell>
    </section>
  );
}

function App() {
  return (
    <div className="min-h-screen bg-slate-100/70 px-4 py-6 text-slate-950">
      <div className="mx-auto max-w-[430px] space-y-4">
        <section className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-lg font-semibold">整理流程静态预览</div>
          <div className="mt-2 text-sm leading-6 text-slate-600">
            这轮只看同一骨架下的三阶段状态：检查第 1 步、检查第 2 步、整理第 3 步。书签树和任务区都改成锁定摘要，不再完整显示。
          </div>
        </section>

        <StageCard
          code="1"
          title="检查第 1 步"
          progressTitle="正在检测失效链接"
          progressSubtitle="当前发现 3 条失效链接"
          rightLabel="第 1/2 项"
          bottomText="已扫描 64 / 128 条链接"
          buttonLabel="取消执行"
        />

        <StageCard
          code="2"
          title="检查第 2 步"
          progressTitle="正在检测重复书签"
          progressSubtitle="当前发现 12 组重复书签"
          rightLabel="第 2/2 项"
          bottomText="已完成当前范围的重复书签聚合"
          buttonLabel="取消执行"
        />

        <StageCard
          code="3"
          title="整理第 3 步"
          progressTitle="正在分析书签"
          progressSubtitle="正在分析第 1/1 批..."
          rightLabel="已处理 0/3 项"
          bottomText="本批包含 3 个待整理书签"
          buttonLabel="取消整理"
        />
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
