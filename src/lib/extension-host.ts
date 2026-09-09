export const isFirefoxWebExtensionEnvironment = () =>
  typeof (globalThis.browser?.runtime as typeof globalThis.browser.runtime & { getBrowserInfo?: unknown })?.getBrowserInfo === 'function';
