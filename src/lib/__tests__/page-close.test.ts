import test from 'node:test';
import assert from 'node:assert/strict';

import { closeCurrentPage } from '../page-navigation';

test('closeCurrentPage browser tabs 失败时会回退到 chrome tabs', async () => {
  const calls: string[] = [];

  await closeCurrentPage({
    browserTabs: {
      getCurrent: async () => {
        calls.push('browser.getCurrent');
        throw new Error('browser failed');
      },
      remove: async () => {
        calls.push('browser.remove');
      },
    },
    chromeTabs: {
      getCurrent: async () => {
        calls.push('chrome.getCurrent');
        return { id: 7 };
      },
      remove: async (tabId: number) => {
        calls.push(`chrome.remove:${tabId}`);
      },
    },
    windowObject: {
      close: () => {
        calls.push('window.close');
      },
    } as Window,
  });

  assert.deepEqual(calls, ['browser.getCurrent', 'chrome.getCurrent', 'chrome.remove:7']);
});

test('closeCurrentPage tabs API 都不可用时回退 window.close', async () => {
  const calls: string[] = [];

  await closeCurrentPage({
    browserTabs: {
      getCurrent: async () => {
        calls.push('browser.getCurrent');
        throw new Error('browser failed');
      },
      remove: async () => {
        calls.push('browser.remove');
      },
    },
    chromeTabs: {
      getCurrent: async () => {
        calls.push('chrome.getCurrent');
        throw new Error('chrome failed');
      },
      remove: async (tabId: number) => {
        calls.push(`chrome.remove:${tabId}`);
      },
    },
    windowObject: {
      close: () => {
        calls.push('window.close');
      },
    } as Window,
  });

  assert.deepEqual(calls, ['browser.getCurrent', 'chrome.getCurrent', 'window.close']);
});
