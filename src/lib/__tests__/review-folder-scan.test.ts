import test from 'node:test';
import assert from 'node:assert/strict';

import { collectFolderReviewSummary } from '../review-folder-scan';

test('collectFolderReviewSummary 会收集包含直接书签的文件夹', () => {
  const tree = [
    {
      id: '1',
      title: '根目录',
      children: [
        { id: '2', title: 'A', url: 'https://a.com' },
        {
          id: '3',
          title: '开发',
          children: [
            { id: '4', title: 'B', url: 'https://b.com' },
            { id: '5', title: 'C', url: 'https://c.com' },
            {
              id: '6',
              title: '',
              children: [{ id: '7', title: 'D', url: 'https://d.com' }],
            },
          ],
        },
      ],
    },
  ];

  assert.deepEqual(collectFolderReviewSummary(tree), [
    { id: '1', title: '根目录', count: 1 },
    { id: '3', title: '开发', count: 2 },
    { id: '6', title: '开发', count: 1 },
  ]);
});

test('collectFolderReviewSummary 不收集没有直接书签的文件夹', () => {
  const tree = [
    {
      id: '1',
      title: '根目录',
      children: [
        {
          id: '2',
          title: '空文件夹',
          children: [{ id: '3', title: '子文件夹', children: [] }],
        },
      ],
    },
  ];

  assert.deepEqual(collectFolderReviewSummary(tree), []);
});
