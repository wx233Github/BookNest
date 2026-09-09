import test from 'node:test';
import assert from 'node:assert/strict';

import { buildReviewScopeGroups, detectRootGroup, getRootEntries, pickScopedNodes } from '../review-scope';

test('detectRootGroup 能识别书签栏/其他书签/移动书签', () => {
  assert.equal(detectRootGroup({ id: '1', title: 'Bookmarks Bar' }, 0), 'toolbar');
  assert.equal(detectRootGroup({ id: '2', title: 'Other Bookmarks' }, 1), 'other');
  assert.equal(detectRootGroup({ id: '3', title: 'Mobile Bookmarks' }, 2), 'mobile');
});

test('getRootEntries 会自动展开 chrome 顶层根节点', () => {
  const tree = [
    {
      id: '0',
      title: '',
      children: [
        { id: '1', title: 'Bookmarks Bar', children: [] },
        { id: '2', title: 'Other Bookmarks', children: [] },
      ],
    },
  ];

  const entries = getRootEntries(tree);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].root, 'toolbar');
  assert.equal(entries[1].root, 'other');
});

test('pickScopedNodes 会按选中的 root/folder 过滤树', () => {
  const tree = [
    {
      id: '0',
      title: '',
      children: [
        {
          id: '1',
          title: 'Bookmarks Bar',
          children: [
            { id: '10', title: 'A', url: 'https://a.com' },
            { id: '11', title: 'Folder A', children: [{ id: '12', title: 'B', url: 'https://b.com' }] },
          ],
        },
      ],
    },
  ];

  const scoped = pickScopedNodes(tree, ['11']);
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].children?.[0].id, '1');
  assert.equal(scoped[0].children?.[0].children?.length, 1);
  assert.equal(scoped[0].children?.[0].children?.[0].id, '11');
});

test('buildReviewScopeGroups 会生成 root 与递归 folder 选项', () => {
  const tree = [
    {
      id: '0',
      title: '',
      children: [
        {
          id: '1',
          title: 'Bookmarks Bar',
          children: [
            { id: '10', title: 'A', url: 'https://a.com' },
            {
              id: '11',
              title: 'Folder A',
              children: [
                { id: '12', title: 'B', url: 'https://b.com' },
                { id: '13', title: 'Nested', children: [{ id: '14', title: 'C', url: 'https://c.com' }] },
              ],
            },
          ],
        },
      ],
    },
  ];

  const groups = buildReviewScopeGroups(tree);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'toolbar');
  assert.deepEqual(groups[0].options, [
    {
      id: '1',
      title: '书签栏',
      path: '书签栏',
      count: 3,
      type: 'root',
      parentId: null,
    },
    {
      id: '11',
      title: 'Folder A',
      path: '书签栏 / Folder A',
      count: 2,
      type: 'folder',
      parentId: '1',
    },
    {
      id: '13',
      title: 'Nested',
      path: '书签栏 / Folder A / Nested',
      count: 1,
      type: 'folder',
      parentId: '11',
    },
  ]);
});
