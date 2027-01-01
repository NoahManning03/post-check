import { settings } from '@devvit/web/server';
import type { InstallSettings } from '../check/requirements.ts';
import { readSettingsPayload, SETTINGS_READ_TIMEOUT_MS, withTimeout } from '../check/settingsRead.ts';

/**
 * Null when Reddit does not return the install settings, or the read takes too long.
 * Callers must not substitute the all-zero defaults: that would ignore the
 * community's thresholds and can report a pass the rules would not allow.
 */
export async function readInstallSettings(): Promise<InstallSettings | null> {
  try {
    const values = await withTimeout(settings.getAll(), SETTINGS_READ_TIMEOUT_MS);
    return readSettingsPayload(values);
  } catch (error) {
    console.error('Could not read install settings', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}
