import test from 'node:test';
import assert from 'node:assert/strict';

import { getSyncCenterDetailItems, getSyncCenterViewModel } from '../sync-center-view-model';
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

test('同步中心折叠图标必须从 lucide-react 导入', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/pages/options/dashboard-tab.tsx'), 'utf8');

  assert.match(source, /ChevronDown/);
  assert.match(source, /import \{[^}]*ChevronDown[^}]*\} from 'lucide-react'/s);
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
