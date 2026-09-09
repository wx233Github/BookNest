type BrowserTabsLike = {
  create?: (createProperties: { url?: string }) => Promise<unknown>;
  getCurrent?: () => Promise<{ id?: number } | null | undefined>;
  remove?: (tabId: number) => Promise<unknown>;
};

type ChromeTabsLike = {
  create?: (createProperties: { url?: string }) => void;
  getCurrent?: () => Promise<{ id?: number } | null | undefined>;
  remove?: (tabId: number) => Promise<unknown>;
};

export const openPageInNewTab = async ({
  url,
  browserTabs,
  chromeTabs,
  windowObject,
}: {
  url: string;
  browserTabs?: BrowserTabsLike;
  chromeTabs?: ChromeTabsLike;
  windowObject?: Window;
}) => {
  try {
    if (browserTabs?.create) {
      await browserTabs.create({ url });
      return;
    }
  } catch {
    // Fall through to next navigation strategy.
  }

  try {
    if (chromeTabs?.create) {
      chromeTabs.create({ url });
      return;
    }
  } catch {
    // Fall through to next navigation strategy.
  }

  if (!windowObject) {
    return;
  }

  const opened = windowObject.open(url, '_blank', 'noopener,noreferrer');
  if (opened) {
    opened.opener = null;
    return;
  }

  windowObject.location.href = url;
};

export const closeCurrentPage = async ({
  browserTabs,
  chromeTabs,
  windowObject,
}: {
  browserTabs?: BrowserTabsLike;
  chromeTabs?: ChromeTabsLike;
  windowObject?: Window;
}) => {
  try {
    if (browserTabs?.getCurrent && browserTabs.remove) {
      const currentTab = await browserTabs.getCurrent();
      if (currentTab?.id !== undefined) {
        await browserTabs.remove(currentTab.id);
        return;
      }
    }
  } catch {
    // Fall through to next close strategy.
  }

  try {
    if (chromeTabs?.getCurrent && chromeTabs.remove) {
      const currentTab = await chromeTabs.getCurrent();
      if (currentTab?.id !== undefined) {
        await chromeTabs.remove(currentTab.id);
        return;
      }
    }
  } catch {
    // Fall through to window.close.
  }

  windowObject?.close();
};
