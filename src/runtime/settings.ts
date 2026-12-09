import { settings } from '@devvit/web/server';
import { defaultInstallSettings, parseInstallSettings, type InstallSettings } from '../check/requirements.ts';

export async function readInstallSettings(): Promise<InstallSettings> {
  try {
    const values = await settings.getAll();
    return parseInstallSettings(values);
  } catch (error) {
    console.error('Could not read install settings', error instanceof Error ? error.message : 'unknown');
    return defaultInstallSettings();
  }
}
