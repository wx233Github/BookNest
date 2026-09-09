import { testAiConnection, testWebdavConnection } from '@/lib/connection-tests';
import type { SettingsData } from '@/lib/dashboard-types';
import type { ConnectionTestResult } from '@/lib/extension';

type PushLog = (message: string, level?: 'info' | 'warning' | 'error') => Promise<void>;
type NetworkAdapterLike = { fetch: (url: string, options?: RequestInit) => Promise<Response> };

export const createConnectionTestActions = (deps: {
  networkAdapter: NetworkAdapterLike;
  pushLog: PushLog;
  runWebdavTest?: typeof testWebdavConnection;
  runAiTest?: typeof testAiConnection;
}) => {
  const runWebdavTest = deps.runWebdavTest ?? testWebdavConnection;
  const runAiTest = deps.runAiTest ?? testAiConnection;

  return {
    testWebdavConnection: (settings: SettingsData): Promise<ConnectionTestResult> =>
      runWebdavTest({
        settings,
        networkAdapter: deps.networkAdapter as Parameters<typeof testWebdavConnection>[0]['networkAdapter'],
        pushLog: deps.pushLog,
      }),
    testAiConnection: (settings: SettingsData): Promise<ConnectionTestResult> =>
      runAiTest({
        settings,
        pushLog: deps.pushLog,
      }),
    __debug: {
      networkAdapter: deps.networkAdapter,
      pushLog: deps.pushLog,
    },
  };
};
