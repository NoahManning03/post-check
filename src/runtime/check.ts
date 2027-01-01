import { reddit } from '@devvit/web/server';
import type { User } from '@devvit/web/server';
import {
  accountAgeDays,
  checkView,
  combineSubredditKarma,
  errorView,
  evaluateRequirements,
  loginView,
  unreadSettingsView,
  type CheckView,
  type Evaluation,
  type InstallSettings,
} from '../check/requirements.ts';
import { readInstallSettings } from './settings.ts';
import { recordOutcome } from './stats.ts';

export async function evaluateAccount(
  user: User,
  install: InstallSettings,
  now = new Date(),
): Promise<Evaluation> {
  let subredditKarma: number | null = null;
  if (install.minSubredditKarma > 0) {
    try {
      const karma = await user.getUserKarmaFromCurrentSubreddit();
      subredditKarma = combineSubredditKarma(karma.fromPosts, karma.fromComments);
    } catch (error) {
      console.error('Subreddit karma lookup failed', error instanceof Error ? error.message : 'unknown');
    }
  }

  return evaluateRequirements(
    {
      accountAgeDays: accountAgeDays(user.createdAt, now),
      postKarma: user.linkKarma,
      commentKarma: user.commentKarma,
      subredditKarma,
      hasVerifiedEmail: user.hasVerifiedEmail,
    },
    install,
  );
}

/**
 * Check the redditor who opened the menu or the post. Does not record a logged-out visit.
 * Pass `{ record: false }` when expanded mode is showing a check the button already counted.
 */
export async function checkViewer(options?: { record?: boolean }): Promise<CheckView> {
  const install = await readInstallSettings();
  if (!install) return unreadSettingsView();
  let user: User | undefined;
  try {
    user = await reddit.getCurrentUser();
  } catch (error) {
    console.error('Could not load the current user', error instanceof Error ? error.message : 'unknown');
    return errorView();
  }
  if (!user) return loginView();

  try {
    const evaluation = await evaluateAccount(user, install);
    if (options?.record !== false) await recordOutcome(evaluation.pass);
    return checkView(evaluation, install.customMessage);
  } catch (error) {
    console.error('Requirement check failed', error instanceof Error ? error.message : 'unknown');
    return errorView();
  }
}
