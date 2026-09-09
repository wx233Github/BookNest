import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReviewRuntimeCompactCard } from '@/components/review-runtime-compact-card';

test('ReviewRuntimeCompactCard 保留固定摘要行高并使用进度动画类', () => {
  const markup = renderToStaticMarkup(createElement(ReviewRuntimeCompactCard, {
    state: {
      title: '正在检测失效链接',
      statusLabel: '运行中',
      progressLabel: null,
      percent: 50,
      summaryText: null,
      summaryHighlight: null,
    },
  }));

  assert.match(markup, /min-h-\[20px\]/);
  assert.match(markup, /duration-700/);
  assert.match(markup, /ease-out/);
});
