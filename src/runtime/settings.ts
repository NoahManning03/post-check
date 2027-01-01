import { settings } from '@devvit/web/server';
import { parseInstallSettings, type InstallSettings } from '../check/requirements.ts';

/**
 * Null when Reddit does not return the install settings.
 * Callers must not substitute the all-zero defaults: that would ignore the
 * community's thresholds and can report a pass the rules would not allow.
 */
export async function readInstallSettings(): Promise<InstallSettings | null> {
  try {
    const values = await settings.getAll();
    return parseInstallSettings(values);
  } catch (error) {
    console.error('Could not read install settings', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}
