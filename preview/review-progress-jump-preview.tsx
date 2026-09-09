import React from 'react';
import { createRoot } from 'react-dom/client';
import { Square } from 'lucide-react';
import '@/styles.css';

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100/70 px-4 py-6 text-slate-950">
      <div className="mx-auto max-w-[430px] space-y-4">
        <section className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-lg font-semibold">方案 B 调整版</div>
          <div className="mt-2 text-sm leading-6 text-slate-600">固定用一套紧凑结构，重点看：把“当前范围 / 已扫描”挪到进度条下面之后，文案是否更顺，切换时还会不会别扭。</div>
        </section>
        {children}
      </div>
    </div>
  );
}

function PreviewShell({ buttonLabel, children }: { buttonLabel: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
      <div className="space-y-4">
        <div className="rounded-xl border border-border/80 bg-card shadow-none">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <div className="text-sm font-semibold text-foreground">选择书签</div>
            <div className="text-xs font-semibold text-primary">全选</div>
          </div>
          <div className="h-[180px] overflow-hidden px-3 py-3">
            <div className="space-y-4 border-l border-border/60 pl-4 text-[15px] font-medium text-foreground/90">
              <div>插件</div>
              <div>百科</div>
              <div>学习</div>
              <div>科学上网</div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="px-1 text-sm font-semibold text-foreground">选择任务</div>
          <div className="overflow-hidden rounded-xl border border-border/75 bg-card shadow-[0_-4px_14px_rgba(15,23,42,0.04)]">
            <div className="divide-y divide-border/55">
              {['检测失效链接', '检测重复书签', '整理书签'].map((item) => (
                <div key={item} className="flex min-h-11 items-center justify-between px-3 text-sm text-primary">
                  <span className="font-semibold leading-5">{item}</span>
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-[5px] border border-primary bg-primary text-primary-foreground" />
                </div>
              ))}
            </div>
            {children}
          </div>
          <button className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-base font-semibold text-primary-foreground shadow-[0_14px_28px_rgba(37,99,235,0.22)]">
            <Square className="h-4 w-4" />
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckCard() {
  return (
    <div className="border-t border-border/60 px-3 pt-3">
      <div className="bg-transparent p-0 shadow-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <div className="text-sm font-semibold text-foreground">正在检测失效链接</div>
          </div>
          <div className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">运行中</div>
        </div>
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground">
            <span>50%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted/90">
            <div className="h-2 w-1/2 rounded-full bg-primary" />
          </div>
          <div className="border-t border-border/50 pt-3">
            <div className="text-xs leading-5 text-muted-foreground">
              当前范围 128 条链接 <span className="mx-1">·</span>
              <span className="font-semibold text-primary">已扫描 64 条</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalyzeCard() {
  return (
    <div className="border-t border-border/60 px-3 pt-3">
      <div className="bg-transparent p-0 shadow-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <div className="text-sm font-semibold text-foreground">正在分析书签</div>
          </div>
          <div className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">运行中</div>
        </div>
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>1/1 批</span>
            <span>50%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted/90">
            <div className="h-2 w-1/3 rounded-full bg-primary" />
          </div>
          <div className="border-t border-border/50 pt-3">
            <div className="text-xs leading-5 text-muted-foreground">
              本批 3 条书签 <span className="mx-1">·</span>
              <span className="font-semibold text-primary">已处理 0/3 项</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OptionCard({ title, summary, buttonLabel, children }: { title: string; summary: string; buttonLabel: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
      <div className="space-y-1">
        <div className="text-base font-semibold text-slate-950">{title}</div>
        <div className="text-sm leading-6 text-slate-600">{summary}</div>
      </div>
      <PreviewShell buttonLabel={buttonLabel}>{children}</PreviewShell>
    </section>
  );
}

function App() {
  return (
    <PageFrame>
      <OptionCard
        title="检查态"
        summary="把“当前范围 128 条链接 / 已扫描 64 条”放到进度条下面，主区只保留标题、状态和进度。"
        buttonLabel="取消执行"
      >
        <CheckCard />
      </OptionCard>

      <OptionCard
        title="分析态"
        summary="保持同一骨架，但把分析相关的信息放在批次和处理计数里，底部一行只补充本批内容。"
        buttonLabel="取消整理"
      >
        <AnalyzeCard />
      </OptionCard>
    </PageFrame>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
