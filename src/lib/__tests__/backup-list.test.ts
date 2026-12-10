import test from 'node:test';
import assert from 'node:assert/strict';

import { getBackupPolicyText, getBackupRows } from '@/lib/view-models';
import { formatDayStamp } from '@/lib/utils';

const DAY = 24 * 3600 * 1000;

/** 固定「现在」，避免断言随真实时间漂移 */
const NOW = new Date(2026, 11, 3, 18, 0, 0).getTime();
const at = (offsetMs: number) => new Date(NOW - offsetMs).toISOString();

test('日期戳：今天/昨天用相对日，更早写月-日，跨年写全年', () => {
  assert.match(formatDayStamp(at(2 * 3600 * 1000), NOW), /^今天 \d{2}:\d{2}$/);
  assert.match(formatDayStamp(at(26 * 3600 * 1000), NOW), /^昨天 \d{2}:\d{2}$/);
  assert.match(formatDayStamp(at(5 * DAY), NOW), /^\d{2}-\d{2} \d{2}:\d{2}$/);
  // 跨年：写成 2025-12-20 14:00，一眼看出不是今年的
  assert.match(formatDayStamp(new Date(2025, 11, 20, 14, 0).toISOString(), NOW), /^2025-12-20 \d{2}:\d{2}$/);
  assert.equal(formatDayStamp(null, NOW), '--');
  assert.equal(formatDayStamp('not-a-date', NOW), '--');
});

test('备份列表：最新一条带标记，永久与恢复态各自独立', () => {
  const rows = getBackupRows(
    [
      { filename: 'a.json', createdAt: at(2 * 3600 * 1000), bookmarkCount: 842, size: 148 * 1024 },
      { filename: 'b.json', createdAt: at(26 * 3600 * 1000), bookmarkCount: 838, size: 146 * 1024, permanent: true },
    ],
    { restoredFilename: 'b.json', now: NOW }
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].isLatest, true);
  assert.equal(rows[1].isLatest, false);
  assert.equal(rows[1].permanent, true);
  // 永久标记与「刚恢复过」是两件事，不能互相覆盖
  assert.equal(rows[1].restored, true);
  assert.equal(rows[0].restored, false);
});

test('备份条目信息：书签数带单位、体积按 KB 取整，缺字段时不显示占位垃圾', () => {
  const rows = getBackupRows(
    [
      { filename: 'a.json', createdAt: at(1000), bookmarkCount: 842, size: 151 * 1024 },
      { filename: 'b.json', createdAt: at(2000) },
    ],
    { now: NOW }
  );

  assert.match(rows[0].itemCountLabel, /842\s*个书签/);
  assert.match(rows[0].sizeLabel, /151\s*KB/);
  // 老备份没有条目数与体积：给占位符或空串，由界面决定是否渲染
  assert.equal(rows[1].itemCountLabel, '—');
  assert.equal(rows[1].sizeLabel, '');
});

test('备份条目按纯书签数显示：全部节点数减文件夹数；无文件夹数时按已是书签数处理', () => {
  const rows = getBackupRows(
    // 元数据 bookmarkCount 统计全部节点（含文件夹），展示要减掉文件夹数
    [{ filename: 'a.json', createdAt: at(1000), bookmarkCount: 151, folderCount: 19 }],
    { now: NOW }
  );
  assert.match(rows[0].itemCountLabel, /132\s*个书签/);

  // 旧备份没有 folderCount：按 0 计，bookmarkCount 直接当书签数
  const legacy = getBackupRows([{ filename: 'b.json', createdAt: at(2000), bookmarkCount: 150 }], { now: NOW });
  assert.match(legacy[0].itemCountLabel, /150\s*个书签/);
});

test('时间戳与相对时间各司其职：日期不会只剩时分', () => {
  const rows = getBackupRows(
    [
      { filename: 'today.json', createdAt: at(2 * 3600 * 1000), bookmarkCount: 10, size: 1024 },
      { filename: 'old.json', createdAt: at(13 * DAY), bookmarkCount: 10, size: 1024 },
    ],
    { now: NOW }
  );

  // 只给 HH:MM 时两天前的备份和今天的长得一样，这是原来的缺陷
  assert.notEqual(rows[0].stamp, rows[1].stamp);
  assert.match(rows[0].stamp, /^今天/);
  assert.match(rows[1].stamp, /^\d{2}-\d{2}/);
  assert.match(rows[1].relative, /天前$/);
});

test('策略行：有同步时间就写「上次同步 HH:MM」，没同步过整句换掉', () => {
  const synced = getBackupPolicyText(10, new Date(2026, 11, 3, 21, 2).toISOString());
  assert.match(synced, /^自动保留最近 10 条 · 上次同步 \d{2}:02$/);
  // 不能拼成「上次同步 尚未同步」
  const never = getBackupPolicyText(10, null);
  assert.equal(/上次同步/.test(never), false);
  assert.match(never, /尚未同步过$/);
});
