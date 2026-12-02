import test from 'node:test';
import assert from 'node:assert/strict';

import { getSyncCenterCard, getSyncCenterDetailItems, getSyncCenterViewModel, getSyncDiffChips } from '../sync-center-view-model';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('同步中心汇总本地新增和云端独有差异，并推荐下载', () => {
  const model = getSyncCenterViewModel({
    status: 'conflict',
    differences: [
      { type: 'added', bookmark: { id: 'local-1', title: '本地书签' } },
      { type: 'deleted', bookmark: { id: 'remote-1', title: '云端书签' } },
      { type: 'deleted', bookmark: { id: 'remote-2', title: '云端书签 2' } },
    ],
  });

  assert.deepEqual(model, {
    hasDifferences: true,
    localCount: 1,
    remoteCount: 2,
    modifiedCount: 0,
    primaryAction: 'syncPull',
  });
});

test('同步正常时不显示差异入口，推荐检查状态', () => {
  assert.deepEqual(
    getSyncCenterViewModel({ status: 'in_sync', differences: [] }),
    {
      hasDifferences: false,
      localCount: 0,
      remoteCount: 0,
      modifiedCount: 0,
      primaryAction: 'refresh',
    }
  );
});

test('差异详情的返回顶部按钮固定在视口右下角，不能占用列表底部', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/pages/options/dashboard-tab.tsx'), 'utf8');

  assert.match(source, /fixed bottom-\[calc\(16px\+env\(safe-area-inset-bottom\)\)\] right-4/);
  assert.match(source, /showScrollToTop/);
});

test('差异详情按方向、节点类型和关键词筛选，并限制当前批次', () => {
  const differences = [
    { type: 'added' as const, bookmark: { id: '1', title: '本地书签', type: 'bookmark' as const } },
    { type: 'deleted' as const, bookmark: { id: '2', title: '云端文件夹', type: 'folder' as const } },
    { type: 'deleted' as const, bookmark: { id: '3', title: '云端书签', type: 'bookmark' as const } },
  ];

  assert.deepEqual(
    getSyncCenterDetailItems(differences, { direction: 'remote', nodeType: 'folder', keyword: '文件', limit: 30 }),
    [{ type: 'deleted', bookmark: { id: '2', title: '云端文件夹', type: 'folder' } }]
  );
});


test('差异详情不提供关键词时仍按节点类型筛选', () => {
  const differences = [
    { type: 'added' as const, bookmark: { id: '1', title: '书签', type: 'bookmark' as const } },
    { type: 'added' as const, bookmark: { id: '2', title: '文件夹', type: 'folder' as const } },
  ];

  assert.deepEqual(
    getSyncCenterDetailItems(differences, { direction: 'local', nodeType: 'bookmark', keyword: '', limit: 30 }),
    [{ type: 'added', bookmark: { id: '1', title: '书签', type: 'bookmark' } }]
  );
});

test('差异行 chip 用文件夹名与书签域名，文件夹优先', () => {
  const differences = [
    { type: 'added' as const, bookmark: { id: '1', title: 'EVE Online - 一个很长很长的站点标题', type: 'bookmark' as const, url: 'https://www.eve.com/zh/news' } },
    { type: 'added' as const, bookmark: { id: '2', title: '游戏', type: 'folder' as const } },
    { type: 'added' as const, bookmark: { id: '3', title: '学习', type: 'folder' as const } },
  ];

  // 文件夹代表一批内容且天然短，先占位；书签退而用域名，避免长标题被切掉
  assert.deepEqual(getSyncDiffChips(differences), ['游戏', '学习']);
  assert.deepEqual(getSyncDiffChips(differences, 3), ['游戏', '学习', 'eve.com']);
});

test('差异行 chip 地址不合法时退回标题，并去掉重复项', () => {
  const differences = [
    { type: 'deleted' as const, bookmark: { id: '1', title: '奇怪的地址', type: 'bookmark' as const, url: 'not-a-url' } },
    { type: 'deleted' as const, bookmark: { id: '2', title: 'A', type: 'bookmark' as const, url: 'https://a.com/1' } },
    { type: 'deleted' as const, bookmark: { id: '3', title: 'A 页', type: 'bookmark' as const, url: 'https://a.com/2' } },
  ];

  assert.deepEqual(getSyncDiffChips(differences, 3), ['奇怪的地址', 'a.com']);
});

test('同步进度条在等网络时不假装百分比，走不确定态动画', () => {
  const page = readFileSync(resolve(process.cwd(), 'src/pages/options/dashboard-tab.tsx'), 'utf8');
  const runtime = readFileSync(resolve(process.cwd(), 'src/lib/use-sync-center-runtime.ts'), 'utf8');

  // 没有可计数的推进时用流动动画；只有逐项写本地（processing + 真实计数）才显示百分比
  assert.match(page, /progress-flow-indeterminate/);
  assert.match(page, /shownProgress/);
  // 同步结束时结构化的「完成」态要留一拍，否则快同步就看不到任何进度
  assert.match(runtime, /SYNC_PROGRESS_HOLD_MS/);
});

test('减少动态偏好覆盖无限流光与旋转，不确定进度整条平移', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /progress-flow-indeterminate[\s\S]{0,200}translateX\(300%\)/);
});

test('单卡三态共用一套骨架，检查中把旧结论降级', () => {
  const page = readFileSync(resolve(process.cwd(), 'src/pages/options/dashboard-tab.tsx'), 'utf8');

  // S1：标题行 → 信息区 → 动作槽 → 节奏行，不再整块重挂载
  assert.match(page, /const infoArea =/);
  assert.match(page, /const actionSlot =/);
  assert.equal(/sync-body-in/.test(page), false);
  // 检查中要把旧结论降级，而不是只在按钮上转圈
  assert.match(page, /正在核对云端/);
  // 云端数字已知且对不上时不翻绿
  assert.match(page, /conclusionIsAligned/);
});

test('上传不再用空转循环伪造进度', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/core/services/sync-engine.ts'), 'utf8');

  assert.equal(/for \(let processed = 0; processed < total; processed \+= batchSize\)/.test(source), false);
});

test('重复检查不能整块闪：降级要延迟，且整块不再重挂载', () => {
  const page = readFileSync(resolve(process.cwd(), 'src/pages/options/dashboard-tab.tsx'), 'utf8');
  const runtime = readFileSync(resolve(process.cwd(), 'src/lib/use-sync-center-runtime.ts'), 'utf8');

  // 快检查（<1s）不产生降级，否则每次检查都灰一下再绿回来
  assert.match(runtime, /VERIFY_DEMOTE_DELAY_MS = 1000/);
  // 单卡结构下不再有整块入场动画（动画重播是「整块闪」的根因）
  assert.equal(/sync-body-in/.test(page), false);
});

test('检查按钮有最短转圈时长，避免刚转就被"打断"', () => {
  const page = readFileSync(resolve(process.cwd(), 'src/pages/options/use-options-page-state.ts'), 'utf8');
  const button = readFileSync(resolve(process.cwd(), 'src/components/ui/button.tsx'), 'utf8');

  // 请求常比一转还快；没有最短时长就只能看到半圈闪一下
  assert.match(page, /SYNC_CHECK_MIN_SPIN_MS = 700/);
  assert.match(page, /remaining > 0[\s\S]{0,400}setSyncCheckState\('success'\)/);
  // 禁用/启用不再让整排按钮瞬间变淡又瞬间复原
  assert.match(button, /transition-\[color,background-color,border-color,opacity\]/);
});

test('同步中心主卡：同步中显示进度而非结论，完成后按完成态满格', () => {
  const base = {
    compare: { status: 'in_sync' as const, differences: [], remoteManifest: { bookmarkCount: 10 } },
    syncState: { lastSyncedAt: null },
    general: { scheduledSyncEnabled: false, syncIntervalMinutes: 60, syncStrategy: 'merge' as const },
    localBookmarkCount: 10,
    now: 1_700_000_000_000,
  };

  const running = getSyncCenterCard({ ...base, shownProgress: { phase: 'processing', processed: 3, total: 10 }, isHoldingCompletion: false, syncAction: 'pull' });
  assert.equal(running.busy, true);
  assert.equal(running.headerTitle, '正在下载同步');
  assert.equal(running.barPercent, 30);
  assert.equal(running.hasRealProgress, true);
  assert.equal(running.donePhases, 1);

  const done = getSyncCenterCard({ ...base, shownProgress: { phase: 'finalizing', processed: 10, total: 10 }, isHoldingCompletion: true, syncAction: 'pull' });
  assert.equal(done.busy, false);
  assert.equal(done.barPercent, 100);
  assert.equal(done.donePhases, 3);
  assert.equal(done.headerTitle, '同步正常');
});

test('同步中心主卡：差异按真实构成分组，只有本地删除时主按钮变成删除云端', () => {
  const card = getSyncCenterCard({
    compare: {
      status: 'conflict',
      differences: [
        { type: 'deleted', deletedLocally: true, bookmark: { id: 'a', title: '游戏', type: 'folder' } },
        { type: 'deleted', deletedLocally: true, bookmark: { id: 'b', title: '某站', url: 'https://www.example.com/x' } },
      ],
    },
    syncState: { lastSyncedAt: '2026-01-01T00:00:00.000Z' },
    general: { scheduledSyncEnabled: false, syncIntervalMinutes: 60, syncStrategy: 'merge' },
    localBookmarkCount: 0,
    shownProgress: null,
    isHoldingCompletion: false,
  });

  assert.deepEqual(card.diffRows.map((row) => row.key), ['locallyDeleted']);
  assert.equal(card.diffRows[0].count, 1, '文件夹不计入纯书签口径');
  assert.deepEqual(card.diffRows[0].chips, ['游戏', 'example.com']);
  assert.equal(card.primaryActionLabel, '删除云端');
  assert.equal(card.statusTone, 'warn');
});
