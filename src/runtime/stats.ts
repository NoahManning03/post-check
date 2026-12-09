import { redis } from '@devvit/web/server';
import { countsFromHash, formatStats, type StatsCounts } from '../check/requirements.ts';

const STATS_KEY = 'stats';

export async function recordOutcome(pass: boolean): Promise<void> {
  try {
    await redis.hIncrBy(STATS_KEY, 'checks', 1);
    await redis.hIncrBy(STATS_KEY, pass ? 'passes' : 'fails', 1);
  } catch (error) {
    console.error('Could not update check stats', error instanceof Error ? error.message : 'unknown');
  }
}

export async function readStats(): Promise<StatsCounts> {
  try {
    const hash = await redis.hGetAll(STATS_KEY);
    return countsFromHash(hash);
  } catch (error) {
    console.error('Could not read check stats', error instanceof Error ? error.message : 'unknown');
    return { checks: 0, passes: 0, fails: 0 };
  }
}

export async function statsText(): Promise<string> {
  return formatStats(await readStats());
}
