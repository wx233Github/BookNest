import { getRuntimePlatformState } from '@/lib/runtime-platform';
import { createExtensionBootstrap } from '@/lib/extension-bootstrap';

export type { DashboardData, SettingsData } from '@/lib/dashboard-types';

export type ConnectionTestResult = {
  ok: boolean;
  message: string;
};

export type RuntimePlatformState = Awaited<ReturnType<typeof getRuntimePlatformState>>;

export const { extensionApi } = createExtensionBootstrap();
