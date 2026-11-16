/**
 * 当前构建的时间标记，格式 MM-DD HH:mm。
 * 构建时由 vite define 注入；开发与测试环境没有注入，回退为 'dev'。
 */
export const BUILD_STAMP = typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : 'dev';

/**
 * 读取扩展清单里的版本号；非扩展环境（开发、测试）回退为 '0.1.0'。
 */
export const getExtensionVersion = () => {
  const chromeApi = (globalThis as { chrome?: typeof chrome }).chrome;
  try {
    const version = chromeApi?.runtime?.getManifest?.().version;
    return typeof version === 'string' && version ? version : '0.1.0';
  } catch {
    return '0.1.0';
  }
};
