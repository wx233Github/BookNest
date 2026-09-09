import { isProbeableBookmarkUrl } from '@/lib/broken-link-scan';

type ExternalUrlResponse = { ok?: boolean; error?: string } | null;

export const createExternalUrlAction = (deps?: {
  browserRuntime?: { sendMessage?: (message: { type: string; url: string }) => Promise<ExternalUrlResponse> };
  chromeRuntime?: {
    sendMessage?: (
      message: { type: string; url: string },
      callback: (result: ExternalUrlResponse) => void
    ) => void;
    lastError?: { message?: string };
  };
}) => ({
  open: async (url: string) => {
    if (!isProbeableBookmarkUrl(url)) {
      throw new Error('仅支持打开 http 或 https 链接');
    }

    const browserRuntime = deps?.browserRuntime ?? globalThis.browser?.runtime;
    if (browserRuntime?.sendMessage) {
      const response = await browserRuntime.sendMessage({ type: 'open-external-url', url }).catch(() => null);
      if (response?.ok) {
        return;
      }
      if (response?.error) {
        throw new Error(response.error);
      }
    }

    const chromeRuntime = deps?.chromeRuntime ?? globalThis.chrome?.runtime;
    if (chromeRuntime?.sendMessage) {
      const sendChromeMessage = chromeRuntime.sendMessage as NonNullable<typeof chromeRuntime.sendMessage>;
      const response = await new Promise<ExternalUrlResponse>((resolve) => {
        try {
          sendChromeMessage({ type: 'open-external-url', url }, (result: ExternalUrlResponse) => {
            if (chromeRuntime.lastError) {
              resolve({ ok: false, error: chromeRuntime.lastError.message });
              return;
            }
            resolve(result ?? null);
          });
        } catch {
          resolve(null);
        }
      });

      if (response?.ok) {
        return;
      }

      if (response?.error) {
        throw new Error(response.error);
      }
    }

    throw new Error('后台未能接管外链打开，请确认扩展已重新加载');
  },
});
