import test from 'node:test';
import assert from 'node:assert/strict';

import { openPageInNewTab } from '../page-navigation';

test('openPageInNewTab browser tabs.create 失败时会回退到 window.open', async () => {
  let openedUrl: string | null = null;

  await openPageInNewTab({
    url: 'https://example.com/review',
    browserTabs: {
      create: async () => {
        throw new Error('tabs create failed');
      },
    },
    windowObject: {
      open: (url: string) => {
        openedUrl = url;
        return { opener: 'placeholder' } as Window;
      },
      location: { href: 'https://example.com/current' } as Location,
    } as Window,
  });

  assert.equal(openedUrl, 'https://example.com/review');
});

test('openPageInNewTab browser/chrome tabs.create 都不可用时会回退到当前页跳转', async () => {
  const location = { href: 'https://example.com/current' } as Location;

  await openPageInNewTab({
    url: 'https://example.com/review',
    browserTabs: {
      create: async () => {
        throw new Error('browser tabs failed');
      },
    },
    chromeTabs: {
      create: () => {
        throw new Error('chrome tabs failed');
      },
    },
    windowObject: {
      open: () => null,
      location,
    } as Window,
  });

  assert.equal(location.href, 'https://example.com/review');
});

test('openPageInNewTab chrome tabs.create 成功时不触发回退', async () => {
  let chromeUrl: string | null = null;
  let fallbackUsed = false;

  await openPageInNewTab({
    url: 'https://example.com/review',
    chromeTabs: {
      create: ({ url }: { url?: string }) => {
        chromeUrl = url ?? null;
      },
    },
    windowObject: {
      open: () => {
        fallbackUsed = true;
        return null;
      },
      location: { href: 'https://example.com/current' } as Location,
    } as Window,
  });

  assert.equal(chromeUrl, 'https://example.com/review');
  assert.equal(fallbackUsed, false);
});
