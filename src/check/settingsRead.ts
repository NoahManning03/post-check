import { hasUnreadableThreshold, parseInstallSettings, type InstallSettings } from './requirements.ts';

/** App-level limit for reading install settings. */
export const SETTINGS_READ_TIMEOUT_MS = 3000;

/** True for a settings object. `{}` is a fresh install. Arrays and null are not. */
export function isSettingsPayload(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse a getAll() result.
 * `{}` uses the fresh-install defaults. Anything that is not a plain object is unreadable.
 */
export function readSettingsPayload(value: unknown): InstallSettings | null {
  if (!isSettingsPayload(value)) return null;
  // An invalid stored threshold must not be read as 0. That would turn the rule off.
  if (hasUnreadableThreshold(value)) return null;
  return parseInstallSettings(value);
}

/**
 * Reject when `work` is still pending after `ms`.
 * The timer is cleared when the read finishes, fails, or times out.
 */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Settings read timed out'));
    }, ms);
  });
  // A late rejection after the timeout must not become an unhandled rejection.
  void work.catch(() => undefined);
  return Promise.race([work, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}
