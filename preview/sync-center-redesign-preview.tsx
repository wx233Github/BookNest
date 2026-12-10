import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownToLine,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudUpload,
  FilePlus2,
  FolderMinus,
  GitMerge,
  History,
  ListFilter,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import '@/styles.css';

type Variant = 'A1' | 'A2' | 'A3';
type Mode = 'difference' | 'synced';
type DetailFilter = 'all' | 'local' | 'remote';

const detailItems = [
  { kind: 'local', title: '什么是触发（trigger）？我们如何帮助被触发的人？', detail: '知乎', icon: FilePlus2 },
  { kind: 'local', title: '知乎', detail: '知乎', icon: FilePlus2 },
  { kind: 'remote', title: '技术社区', detail: '文件夹', icon: FolderMinus },
  { kind: 'remote', title: '游戏平台', detail: '文件夹', icon: FolderMinus },
  { kind: 'remote', title: '杉果游戏_玩家互动交流社区', detail: '书签', icon: FolderMinus },
];

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-950 sm:px-6"><div className="mx-auto max-w-[470px]">{children}</div></main>;
}

function Button({ children, tone = 'outline', onClick }: { children: React.ReactNode; tone?: 'primary' | 'outline' | 'soft'; onClick?: () => void }) {
  const classes = tone === 'primary' ? 'border-primary bg-primary text-primary-foreground shadow-sm' : tone === 'soft' ? 'border-transparent bg-primary/10 text-primary' : 'border-slate-200 bg-white text-slate-800';
  return <button onClick={onClick} className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold ${classes}`}>{children}</button>;
}

function Header({ onBack }: { onBack?: () => void }) {
  return <header className="mb-5 flex items-center gap-3 px-1">{onBack ? <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-700 hover:bg-white"><ArrowLeft className="h-5 w-5" /></button> : <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-primary shadow-sm"><Cloud className="h-4 w-4" /></div>}<div><div className="text-xs font-medium text-slate-500">BookNest</div><h1 className="text-xl font-semibold">同步中心</h1><div className="mt-0.5 text-xs text-slate-500">云端同步与备份</div></div></header>;
}

function PreviewControls({ variant, setVariant, mode, setMode }: { variant: Variant; setVariant: (value: Variant) => void; mode: Mode; setMode: (value: Mode) => void }) {
  return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"><div className="grid grid-cols-3 gap-1">{(['A1', 'A2', 'A3'] as Variant[]).map((item) => <button key={item} onClick={() => setVariant(item)} className={`rounded-xl px-2 py-2 text-left ${variant === item ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'}`}><div className="text-xs font-semibold">方案 {item.slice(1)}</div><div className="mt-0.5 text-[11px] opacity-75">{item === 'A1' ? '推荐动作' : item === 'A2' ? '状态摘要' : '平衡卡片'}</div></button>)}</div><div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"><button onClick={() => setMode('difference')} className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${mode === 'difference' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>有差异</button><button onClick={() => setMode('synced')} className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${mode === 'synced' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>无差异</button></div></section>;
}

function MetaLine({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between py-2 text-sm"><span className="text-slate-500">{label}</span><span className="font-medium text-slate-800">{value}</span></div>; }

function MoreActions() {
  const [open, setOpen] = useState(false);
  return <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm"><button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-2 py-2 text-sm font-semibold text-slate-700"><span>更多同步操作</span><ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} /></button>{open ? <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><Button><Upload className="h-4 w-4" />上传到云端</Button><Button><GitMerge className="h-4 w-4" />合并同步</Button><Button><RefreshCw className="h-4 w-4" />重新检查</Button></div> : null}</section>;
}

function SyncedState({ variant }: { variant: Variant }) {
  if (variant === 'A1') return <><section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div><div><div className="text-lg font-semibold">书签已保持同步</div><p className="mt-1 text-sm leading-6 text-slate-500">本地与云端内容一致，可以继续正常使用。</p></div></div><div className="mt-5 border-t border-slate-100 pt-3"><MetaLine label="本地书签" value="423 条" /><MetaLine label="云端书签" value="423 条" /><MetaLine label="上次同步" value="今天 14:12" /></div><div className="mt-4 grid"><Button><RefreshCw className="h-4 w-4" />检查同步状态</Button></div></section><SyncProtection /></>;
  if (variant === 'A2') return <><section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-emerald-600"><CheckCircle2 className="h-4 w-4" />同步正常</div><div className="mt-1 text-xs text-slate-500">本地与云端没有差异</div></div><button className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button></div><div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl bg-slate-50"><div className="px-3 py-3 text-center"><div className="text-lg font-semibold">423</div><div className="mt-1 text-[11px] text-slate-500">本地书签</div></div><div className="px-3 py-3 text-center"><div className="text-lg font-semibold">423</div><div className="mt-1 text-[11px] text-slate-500">云端书签</div></div><div className="px-3 py-3 text-center"><div className="text-lg font-semibold">14:12</div><div className="mt-1 text-[11px] text-slate-500">最近同步</div></div></div></section><SyncProtection /></>;
  return <><section className="rounded-3xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center gap-3 p-5"><div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="text-base font-semibold">同步正常</div><div className="mt-1 text-xs text-slate-500">本地与云端内容一致 · 今天 14:12</div></div><button className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500"><RefreshCw className="h-4 w-4" /></button></div><div className="grid grid-cols-2 border-t border-slate-100"><div className="px-5 py-3"><div className="text-xs text-slate-500">本地书签</div><div className="mt-1 text-lg font-semibold">423</div></div><div className="border-l border-slate-100 px-5 py-3"><div className="text-xs text-slate-500">云端书签</div><div className="mt-1 text-lg font-semibold">423</div></div></div></section><SyncProtection /></>;
}

function SyncProtection() { return <section className="mt-4 flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500"><ShieldCheck className="h-4 w-4" /></div><div><div className="text-sm font-semibold">同步保护已开启</div><div className="mt-1 text-xs leading-5 text-slate-500">同步前自动创建云端备份</div></div><ChevronRight className="ml-auto h-4 w-4 text-slate-400" /></section>; }

function DifferenceA1({ onDetails }: { onDetails: () => void }) { return <><section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"><div className="p-5"><div className="flex items-start gap-3"><div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><RefreshCw className="h-5 w-5" /></div><div><div className="text-lg font-semibold">检测到同步差异</div><p className="mt-1 text-sm leading-6 text-slate-500">本地与云端各有变更，先选择希望保留的一侧。</p></div></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-blue-50 px-4 py-3"><div className="text-2xl font-semibold text-primary">2</div><div className="mt-1 text-xs font-medium text-slate-500">本地新增</div></div><div className="rounded-2xl bg-slate-50 px-4 py-3"><div className="text-2xl font-semibold">423</div><div className="mt-1 text-xs font-medium text-slate-500">云端独有</div></div></div><div className="mt-5"><div className="text-xs font-medium text-slate-500">推荐操作</div><div className="mt-2 grid"><Button tone="primary"><ArrowDownToLine className="h-4 w-4" />下载到本地</Button></div><p className="mt-2 text-xs leading-5 text-slate-500">云端内容较多，下载能让本地与云端一致。</p></div></div><div className="border-t border-slate-100 px-3 py-2"><button onClick={onDetails} className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-sm font-semibold text-slate-700"><span>查看 425 项差异详情</span><ChevronRight className="h-4 w-4 text-slate-400" /></button></div></section><MoreActions /><div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />执行同步前自动创建云端备份</div></>; }

function DifferenceA2({ onDetails }: { onDetails: () => void }) { return <><section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><div className="text-sm font-semibold">同步需要处理</div><p className="mt-1 text-xs leading-5 text-slate-500">本地与云端内容不一致</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-600">425 项差异</span></div><div className="mt-4 grid grid-cols-2 divide-x divide-slate-100 rounded-2xl bg-slate-50"><div className="px-4 py-3"><div className="text-xl font-semibold text-primary">2</div><div className="mt-1 text-xs text-slate-500">本地新增</div></div><div className="px-4 py-3"><div className="text-xl font-semibold">423</div><div className="mt-1 text-xs text-slate-500">云端独有</div></div></div><div className="mt-4 grid grid-cols-2 gap-2"><Button tone="primary"><ArrowDownToLine className="h-4 w-4" />下载到本地</Button><Button onClick={onDetails}><ListFilter className="h-4 w-4" />查看差异</Button></div></section><MoreActions /><SyncProtection /></>; }

function DifferenceA3({ onDetails }: { onDetails: () => void }) { return <><section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center gap-3 p-5"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><RefreshCw className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="text-base font-semibold">检测到 425 项同步差异</div><div className="mt-1 text-xs text-slate-500">本地新增 2 项 · 云端独有 423 项</div></div></div><div className="border-t border-slate-100 p-4"><div className="grid grid-cols-2 gap-2"><Button tone="primary"><ArrowDownToLine className="h-4 w-4" />下载到本地</Button><Button onClick={onDetails}><SlidersHorizontal className="h-4 w-4" />查看详情</Button></div><p className="mt-3 text-xs leading-5 text-slate-500">建议以云端为准；更多同步方式可在下方展开。</p></div></section><MoreActions /><SyncProtection /></>; }

function Details({ onBack }: { onBack: () => void }) {
  const [filter, setFilter] = useState<DetailFilter>('all');
  const visible = filter === 'all' ? detailItems : detailItems.filter((item) => item.kind === filter);
  return <><Header onBack={onBack} /><section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><div className="text-sm font-semibold">425 项待处理差异</div><p className="mt-1 text-xs leading-5 text-slate-500">用于确认同步影响范围，不需要逐项处理。</p></div><ListFilter className="h-5 w-5 text-slate-400" /></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1">{([{ id: 'all', label: '全部 425' }, { id: 'local', label: '本地新增 2' }, { id: 'remote', label: '云端独有 423' }] as const).map((tab) => <button key={tab.id} onClick={() => setFilter(tab.id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${filter === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>{tab.label}</button>)}</div><div className="mt-3">{visible.map((item, index) => { const Icon = item.icon; return <div key={`${item.kind}-${index}`} className="flex items-start gap-3 px-1 py-3 [&+&]:border-t [&+&]:border-slate-100"><div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${item.kind === 'local' ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'}`}><Icon className="h-4 w-4" /></div><div className="min-w-0"><div className="text-xs font-medium text-slate-500">{item.kind === 'local' ? '本地新增' : '云端独有'}</div><div className="mt-1 truncate text-sm font-semibold">{item.title}</div><div className="mt-1 text-xs text-slate-500">{item.detail}</div></div></div>; })}</div></section></>;
}

function App() {
  const [variant, setVariant] = useState<Variant>('A1');
  const [mode, setMode] = useState<Mode>('difference');
  const [details, setDetails] = useState(false);
  return <Shell><PreviewControls variant={variant} setVariant={setVariant} mode={mode} setMode={setMode} />{details ? <Details onBack={() => setDetails(false)} /> : <><Header />{mode === 'synced' ? <SyncedState variant={variant} /> : variant === 'A1' ? <DifferenceA1 onDetails={() => setDetails(true)} /> : variant === 'A2' ? <DifferenceA2 onDetails={() => setDetails(true)} /> : <DifferenceA3 onDetails={() => setDetails(true)} />}</>}</Shell>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
