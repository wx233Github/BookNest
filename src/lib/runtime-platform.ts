export type RuntimePlatformState = {
  os: string | null;
  isAndroid: boolean;
  source?: 'platformInfo' | 'uaData' | 'userAgent' | 'fallback';
};

const getRuntime = () => globalThis.browser?.runtime || globalThis.chrome?.runtime;

type NavigatorWithUAData = Navigator & {
  userAgentData?: {
    platform?: string;
  };
};

const detectAndroidFromNavigator = (): RuntimePlatformState => {
  if (typeof navigator === 'undefined') {
    return { os: null, isAndroid: false, source: 'fallback' };
  }

  const uaDataPlatform = (navigator as NavigatorWithUAData).userAgentData?.platform?.toLowerCase?.();
  if (uaDataPlatform?.includes('android')) {
    return { os: 'android', isAndroid: true, source: 'uaData' };
  }

  const userAgent = navigator.userAgent?.toLowerCase?.() ?? '';
  if (userAgent.includes('android') || userAgent.includes('kiwi')) {
    return { os: 'android', isAndroid: true, source: 'userAgent' };
  }

  return { os: null, isAndroid: false, source: 'fallback' };
};

export const getRuntimePlatformState = async (): Promise<RuntimePlatformState> => {
  const navigatorState = detectAndroidFromNavigator();

  const runtime = getRuntime();
  if (runtime?.getPlatformInfo) {
    try {
      const info = await runtime.getPlatformInfo();
      const os = typeof info?.os === 'string' ? info.os : null;
      if (os) {
        if (os !== 'android' && navigatorState.isAndroid) {
          return navigatorState;
        }

        return {
          os,
          isAndroid: os === 'android',
          source: 'platformInfo',
        };
      }
    } catch {
      // Ignore platform API failure and fall back to navigator-based detection.
    }
  }

  return navigatorState;
};

export const isAndroidPlatform = async () => {
  const platform = await getRuntimePlatformState();
  return platform.isAndroid;
};
