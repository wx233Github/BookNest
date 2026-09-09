import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspaceSource = readFileSync(join(process.cwd(), 'src', 'components', 'review-task-workspace.tsx'), 'utf8');

test('运行中的取消按钮不再同时显示 Loader2 和 Square', () => {
  assert.match(workspaceSource, /Square className="h-3\.5 w-3\.5"/);
  assert.doesNotMatch(
    workspaceSource,
    /Loader2 className="h-4 w-4 animate-spin"[\s\S]*Square className="h-3\.5 w-3\.5"/
  );
});
