const HOST_ID = 'bookmark-assistant-auto-organize-banner';

const chromeRuntime = globalThis.chrome?.runtime;
const browserRuntime = globalThis.browser?.runtime;

export type AutoOrganizeSuggestionReadyMessage = {
  type?: string;
  message?: string;
  tone?: 'success' | 'failure';
};

type RuntimeMessagePayload = {
  type: 'open-auto-organize-page';
};

type RuntimeMessageListener = (message: AutoOrganizeSuggestionReadyMessage) => undefined;

type ChromeRuntimeLike = {
  sendMessage?: (message: RuntimeMessagePayload, callback?: () => void) => void;
  lastError?: unknown;
  onMessage?: {
    addListener?: (listener: RuntimeMessageListener) => void;
  };
};

type BrowserRuntimeLike = {
  sendMessage?: (message: RuntimeMessagePayload) => Promise<unknown>;
  onMessage?: {
    addListener?: (listener: RuntimeMessageListener) => void;
  };
};

const removeBanner = () => {
  document.getElementById(HOST_ID)?.remove();
};

export const openAutoOrganizePage = (deps: {
  chromeRuntime?: ChromeRuntimeLike;
  browserRuntime?: BrowserRuntimeLike;
} = {}) => {
  const activeChromeRuntime = deps.chromeRuntime ?? chromeRuntime;
  const activeBrowserRuntime = deps.browserRuntime ?? browserRuntime;

  if (activeChromeRuntime?.sendMessage) {
    try {
      activeChromeRuntime.sendMessage({ type: 'open-auto-organize-page' }, () => {
        void activeChromeRuntime.lastError;
      });
      return;
    } catch {
      // Ignore Chrome runtime delivery failures and continue to browser fallback.
    }
  }

  if (activeBrowserRuntime?.sendMessage) {
    try {
      void activeBrowserRuntime.sendMessage({ type: 'open-auto-organize-page' }).catch(() => undefined);
    } catch {
      // Ignore message delivery failures on unsupported pages.
    }
  }
};

export const createAutoOrganizeSuggestionReadyListener = (
  onReadyMessage: (messageText: string, tone?: 'success' | 'failure') => void
): RuntimeMessageListener => {
  return (message) => {
    if (message?.type !== 'auto-organize-suggestion-ready') {
      return undefined;
    }

    onReadyMessage(
      typeof message.message === 'string' ? message.message : '已生成书签整理建议',
      message?.tone === 'failure' ? 'failure' : 'success'
    );
    return undefined;
  };
};

const createBanner = (messageText: string, tone: 'success' | 'failure' = 'success') => {
  removeBanner();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.top = '16px';
  host.style.left = '50%';
  host.style.transform = 'translateX(-50%)';
  host.style.zIndex = '2147483647';
  host.style.width = 'min(92vw, 420px)';
  host.style.pointerEvents = 'auto';

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
      }
      .banner {
        display: flex;
        align-items: center;
        gap: 12px;
        border-radius: 16px;
        background: rgba(255, 255, 255, 0.98);
        color: #0f172a;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.12);
        border: 1px solid rgba(148, 163, 184, 0.22);
        padding: 12px 14px;
        font: 500 14px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .banner.failure {
        border-color: rgba(245, 158, 11, 0.34);
      }
      .icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 10px;
        height: 10px;
        border-radius: 999px;
        background: #3b82f6;
        flex-shrink: 0;
      }
      .banner.failure .icon {
        background: #f59e0b;
      }
      .message {
        flex: 1;
        min-width: 0;
      }
      .action {
        border: 0;
        border-radius: 999px;
        background: #3b82f6;
        color: #eff6ff;
        font: inherit;
        font-weight: 700;
        padding: 8px 12px;
        cursor: pointer;
      }
      .close {
        border: 0;
        background: transparent;
        color: rgba(15, 23, 42, 0.45);
        font: 700 16px/1 sans-serif;
        padding: 2px 4px;
        cursor: pointer;
      }
    </style>
    <div class="banner ${tone}" role="button" tabindex="0" aria-label="${messageText}">
      <span class="icon" aria-hidden="true"></span>
      <div class="message">${messageText}</div>
      <button class="action" type="button">查看</button>
      <button class="close" type="button" aria-label="关闭">×</button>
    </div>
  `;

  const banner = shadow.querySelector<HTMLElement>('.banner');
  const action = shadow.querySelector<HTMLButtonElement>('.action');
  const close = shadow.querySelector<HTMLButtonElement>('.close');

  const handleOpen = () => {
    openAutoOrganizePage();
    removeBanner();
  };

  banner?.addEventListener('click', handleOpen);
  banner?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleOpen();
    }
  });
  action?.addEventListener('click', (event) => {
    event.stopPropagation();
    handleOpen();
  });
  close?.addEventListener('click', (event) => {
    event.stopPropagation();
    removeBanner();
  });

  document.documentElement.appendChild(host);
};

export const registerRuntimeMessageListener = (deps: {
  chromeRuntime?: ChromeRuntimeLike;
  browserRuntime?: BrowserRuntimeLike;
  onReadyMessage?: (messageText: string, tone?: 'success' | 'failure') => void;
} = {}) => {
  const activeChromeRuntime = deps.chromeRuntime ?? chromeRuntime;
  const activeBrowserRuntime = deps.browserRuntime ?? browserRuntime;
  const onMessage = createAutoOrganizeSuggestionReadyListener(deps.onReadyMessage ?? createBanner);

  if (activeChromeRuntime?.onMessage?.addListener) {
    activeChromeRuntime.onMessage.addListener(onMessage);
    return 'chrome';
  }

  if (activeBrowserRuntime?.onMessage?.addListener) {
    activeBrowserRuntime.onMessage.addListener(onMessage);
    return 'browser';
  }

  return 'none';
};

registerRuntimeMessageListener();
