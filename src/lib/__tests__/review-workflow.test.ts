import test from 'node:test';
import assert from 'node:assert/strict';

import { createEmptyReviewWorkflow } from '../dashboard-defaults';
import { buildReviewWorkflow } from '../review-workflow';

test('切回 idle 时重置 review workflow', () => {
  const previous = {
    stage: 'suggestions_ready' as const,
    stages: {
      folder_review: '2026-04-10T10:00:00.000Z',
      global_dedupe: '2026-04-10T10:05:00.000Z',
      suggestions_ready: '2026-04-10T10:10:00.000Z',
    },
  };

  assert.deepEqual(buildReviewWorkflow(previous, 'idle', '2026-04-10T10:20:00.000Z'), createEmptyReviewWorkflow());
});

test('进入 folder_review 时仅记录 folder_review 时间', () => {
  const next = buildReviewWorkflow(createEmptyReviewWorkflow(), 'folder_review', '2026-04-10T10:00:00.000Z');

  assert.deepEqual(next, {
    stage: 'folder_review',
    stages: {
      folder_review: '2026-04-10T10:00:00.000Z',
      global_dedupe: null,
      suggestions_ready: null,
    },
  });
});

test('进入 global_dedupe 时保留已有 folder_review 时间', () => {
  const previous = {
    stage: 'folder_review' as const,
    stages: {
      folder_review: '2026-04-10T10:00:00.000Z',
      global_dedupe: null,
      suggestions_ready: null,
    },
  };

  assert.deepEqual(buildReviewWorkflow(previous, 'global_dedupe', '2026-04-10T10:05:00.000Z'), {
    stage: 'global_dedupe',
    stages: {
      folder_review: '2026-04-10T10:00:00.000Z',
      global_dedupe: '2026-04-10T10:05:00.000Z',
      suggestions_ready: null,
    },
  });
});

test('进入 suggestions_ready 时补齐前序阶段时间', () => {
  const next = buildReviewWorkflow(createEmptyReviewWorkflow(), 'suggestions_ready', '2026-04-10T10:10:00.000Z');

  assert.deepEqual(next, {
    stage: 'suggestions_ready',
    stages: {
      folder_review: '2026-04-10T10:10:00.000Z',
      global_dedupe: '2026-04-10T10:10:00.000Z',
      suggestions_ready: '2026-04-10T10:10:00.000Z',
    },
  });
});
