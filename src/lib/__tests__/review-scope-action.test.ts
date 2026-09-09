import test from 'node:test';
import assert from 'node:assert/strict';

import { createReviewScopeAction } from '../review-scope-action';
import type { BookmarkNode } from '@/core/types/bookmark';
import type { ReviewScopeGroup } from '../review-workspace-types';

test('createReviewScopeAction 会读取树并委托 buildGroups', async () => {
  const tree: BookmarkNode[] = [{ id: '1', title: 'Root' }];
  const groups: ReviewScopeGroup[] = [{ id: 'toolbar', title: 'G1', description: 'desc', options: [] }];
  const action = createReviewScopeAction({
    getTree: async () => tree,
    buildGroups: (tree) => {
      assert.deepEqual(tree, [{ id: '1', title: 'Root' }]);
      return groups;
    },
  });

  const result = await action.getGroups();
  assert.deepEqual(result, groups);
});
