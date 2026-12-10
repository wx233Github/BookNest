const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const cloneValue = <T>(value: T): T => {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value)) as T;
};

const deepMerge = <T extends object>(base: T, override: unknown): T => {
  if (!isRecord(override)) {
    return cloneValue(base);
  }

  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };

  for (const [key, value] of Object.entries(override)) {
    const current = result[key];

    if (Array.isArray(value)) {
      result[key] = [...value];
      continue;
    }

    if (isRecord(value) && isRecord(current)) {
      result[key] = deepMerge(current, value);
      continue;
    }

    result[key] = value;
  }

  return result as T;
};

type RuntimeConfigShape = {
  defaultSettings?: unknown;
  mockScenario?: unknown;
  brand?: unknown;
  popupLayoutMeta?: unknown;
  optionsTabMeta?: unknown;
  extensionActionMessages?: unknown;
};

const readRuntimeConfig = (): RuntimeConfigShape => {
  const runtimeConfig = (globalThis as { __BOOKMARK_ASSISTANT_CONFIG__?: unknown }).__BOOKMARK_ASSISTANT_CONFIG__;
  return isRecord(runtimeConfig) ? runtimeConfig : {};
};

export const resolveRuntimeConfigSection = <T extends object>(
  key: keyof RuntimeConfigShape,
  base: T
): T => deepMerge(base, readRuntimeConfig()[key]);
