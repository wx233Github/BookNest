declare global {
  var chrome: typeof globalThis.chrome;
  var browser: typeof globalThis.chrome;

  interface GlobalThis {
    browser: typeof chrome;
  }
}

export {};
