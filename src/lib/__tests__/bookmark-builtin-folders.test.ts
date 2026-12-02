import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_FOLDER_CANONICAL_TITLE,
  canonicalBuiltinFolderTitle,
  canonicalizeBookmarks,
  buildFolderIndex,
  ensureFolderPath,
  isInsideBuiltinFolder,
} from '@/core/services/bookmark-sync-utils';
import type { Bookmark } from '@/core/types/bookmark';
import type { BookmarkNode } from '@/core/types';

const folder = (title: string, parentPath: string[] = []): Bookmark => ({
  id: `f-${title}-${parentPath.join('/')}`,
  localId: 'l',
  type: 'folder',
  title,
  url: '',
  root: 'toolbar',
  parentPath,
  parentId: 'toolbar:__root__',
  createdAt: '2026-01-01T00:00:00Z',
  modifiedAt: '2026-01-01T00:00:00Z',
  platform: 'chrome',
} as Bookmark);

test('内置文件夹别名规范名统一为 Quick Access', () => {
  assert.equal(canonicalBuiltinFolderTitle('启始页'), BUILTIN_FOLDER_CANONICAL_TITLE);
  assert.equal(canonicalBuiltinFolderTitle('起始页'), BUILTIN_FOLDER_CANONICAL_TITLE);
  assert.equal(canonicalBuiltinFolderTitle('Quick Access'), BUILTIN_FOLDER_CANONICAL_TITLE);
  assert.equal(canonicalBuiltinFolderTitle('快速访问'), BUILTIN_FOLDER_CANONICAL_TITLE);
  assert.equal(canonicalBuiltinFolderTitle('游戏'), '游戏');
});

test('canonicalizeBookmarks 把文件夹标题与父路径里的别名都换成规范名', () => {
  const result = canonicalizeBookmarks([folder('启始页'), folder('子目录', ['启始页'])]);
  const titles = result.map((b) => b.title);
  assert.ok(titles.includes('Quick Access'));
  const child = result.find((b) => b.title === '子目录');
  assert.deepEqual(child?.parentPath, ['Quick Access']);
});

test('buildFolderIndex 用规范名索引，本地叫「启始页」也能匹配云端的「Quick Access」', async () => {
  const tree = [{
    id: '0', title: '', children: [{
      id: '1', title: '书签栏', children: [
        { id: 'qa', title: '启始页', children: [] },
      ],
    }],
  }] as unknown as BookmarkNode[];

  const index = buildFolderIndex(tree);
  const created: string[] = [];
  const adapter = {
    createBookmark: async ({ title }: { title: string }) => {
      created.push(title);
      return { id: 'new', title, children: [] } as unknown as BookmarkNode;
    },
  };
  const id = await ensureFolderPath(adapter as never, index, 'toolbar', [BUILTIN_FOLDER_CANONICAL_TITLE]);
  assert.equal(id, 'qa', '应复用本地的「启始页」文件夹而不是新建');
  assert.deepEqual(created, [], '不应新建文件夹');
});

test('isInsideBuiltinFolder 识别内置文件夹本体与其子项', () => {
  assert.equal(isInsideBuiltinFolder(folder('启始页')), true);
  assert.equal(isInsideBuiltinFolder(folder('子目录', ['启始页'])), true);
  assert.equal(isInsideBuiltinFolder(folder('游戏')), false);
});
