import React from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronRight, ExternalLink, Files, PencilLine } from 'lucide-react';
import '@/styles.css';

function PreviewFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100/70 px-4 py-6 text-slate-950">
      <div className="mx-auto max-w-[430px] space-y-4">
        <section className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-lg font-semibold">整理结果页优化预览</div>
          <div className="mt-2 text-sm leading-6 text-slate-600">
            这轮只看三件事：压缩统计区高度、把整理摘要收轻、让建议卡右侧操作弱一点，首屏把注意力还给建议列表。
          </div>
        </section>
        {children}
      </div>
    </div>
  );
}

function ResultShell({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
      <div className="space-y-3 bg-card">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 border-b border-border/35 pb-1">
            <div className="flex w-full items-center gap-2 text-left sm:w-auto">
              <Files className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1 text-left">
                <div className="text-base font-semibold leading-6 text-foreground">整理书签</div>
              </div>
            </div>
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

function DenseStats() {
  const items = [
    { value: 3, label: '重命名' },
    { value: 0, label: '移动' },
    { value: 0, label: '删除' },
    { value: 0, label: '新建目录' },
  ];

  return (
    <div className="grid grid-cols-4 divide-x divide-border/40 bg-transparent">
      {items.map((item) => (
        <div key={item.label} className="px-2 py-2 text-center">
          <div className="text-2xl font-semibold leading-none text-foreground">{item.value}</div>
          <div className="mt-1 text-[11px] leading-4 text-muted-foreground">{item.label}</div>
        </div>
      ))}
    </div>
  );
}

function SuggestionCard({
  title,
  originalTitle,
  domain,
}: {
  title: string;
  originalTitle: string;
  domain: string;
}) {
  return (
    <div className="px-1 py-3 first:pt-0 last:pb-0 [&+&]:border-t [&+&]:border-border/35">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border border-primary bg-primary text-primary-foreground">
          <span className="h-2 w-2 rounded-full bg-current" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 text-sm font-semibold leading-5 text-foreground line-clamp-2">{title}</div>
            <button className="inline-flex h-7 items-center rounded-full bg-primary/8 px-2.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/12">
              <PencilLine className="mr-1 h-3 w-3" />
              重命名
            </button>
          </div>
          <div className="text-sm leading-6 text-muted-foreground line-clamp-2">{originalTitle}</div>
          <div className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-primary/90">
            <span className="truncate">{domain}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
}

function SuggestionGroup() {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 border-t border-border/60 pt-3">
        <ChevronRight className="h-4 w-4 rotate-90 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <div className="text-sm font-semibold text-foreground">重命名</div>
          <div className="text-sm font-medium text-muted-foreground">3 条书签</div>
        </div>
      </div>
      <div className="space-y-0">
        <SuggestionCard
          title="光铸骑吧表情高清大图"
          originalTitle="百度贴吧表情高清大图_光铸骑吧_百度贴吧"
          domain="tieba.baidu.com"
        />
        <SuggestionCard
          title="模拟星球"
          originalTitle="模拟星球"
          domain="alteredqualia.com"
        />
        <SuggestionCard
          title="国外免费邮箱注册推荐 / 无需手机号"
          originalTitle="2024年5个国外邮箱注册不需要手机号且免费"
          domain="extrabux.com"
        />
      </div>
    </div>
  );
}

function App() {
  return (
    <PreviewFrame>
      <ResultShell>
        <DenseStats />
        <SuggestionGroup />
      </ResultShell>
    </PreviewFrame>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
