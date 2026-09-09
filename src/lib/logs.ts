export type ExtensionLogLevel = 'info' | 'warning' | 'error';

export type ExtensionLogEntry = {
  id: string;
  at: string;
  message: string;
  level: ExtensionLogLevel;
};

export const LOG_RETENTION_DAYS = 14;
export const MAX_LOG_COUNT = 100;

const LOG_RETENTION_MS = LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const toTimestamp = (value: string) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
};

export const pruneLogs = (logs: ExtensionLogEntry[], now = Date.now()): ExtensionLogEntry[] => {
  const cutoff = now - LOG_RETENTION_MS;

  return logs
    .filter((log) => {
      const timestamp = toTimestamp(log.at);
      return timestamp !== null && timestamp >= cutoff;
    })
    .sort((a, b) => (toTimestamp(b.at) ?? 0) - (toTimestamp(a.at) ?? 0))
    .slice(0, MAX_LOG_COUNT);
};

export const appendLogEntry = (logs: ExtensionLogEntry[], entry: ExtensionLogEntry, now = Date.now()): ExtensionLogEntry[] => {
  return pruneLogs([entry, ...logs], now);
};
