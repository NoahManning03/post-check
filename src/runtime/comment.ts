import { context, reddit } from '@devvit/web/server';
import type { OnPostSubmitRequest } from '@devvit/web/shared';
import { isT3 } from '@devvit/web/shared';
import { checkView, failureComment, isAppAccount, isOwnApp } from '../check/requirements.ts';
import { evaluateAccount } from './check.ts';
import { readInstallSettings } from './settings.ts';
import { recordOutcome } from './stats.ts';

/**
 * One user lookup and, only on a miss, one comment.
 * Runs only when the moderator turned the setting on. Does not remove the post.
 */
export async function maybeCommentOnFail(event: OnPostSubmitRequest): Promise<void> {
  const install = await readInstallSettings();
  // A failed settings read is not "comments are off" in the saved config, and it
  // is not a license to judge the post against empty thresholds.
  if (!install || !install.commentOnFail) return;

  const author = event.author;
  const postId = event.post?.id;
  if (!author?.name || !postId || !isT3(postId)) return;
  if (isAppAccount(author.accountType)) return;
  if (isOwnApp(author.name, ['post-check', context.appSlug])) return;

  const [appUser, account] = await Promise.all([
    reddit.getAppUser().catch(() => undefined),
    reddit.getUserByUsername(author.name),
  ]);
  if (appUser && isOwnApp(author.name, [appUser.username])) return;
  if (!account) {
    console.error('Could not load the post author for a requirement check');
    return;
  }

  const evaluation = await evaluateAccount(account, install);
  await recordOutcome(evaluation.pass);
  if (evaluation.pass) return;

  try {
    const comment = await reddit.submitComment({
      id: postId,
      text: failureComment(checkView(evaluation, install.customMessage)),
      runAs: 'APP',
    });
    try {
      await comment.distinguish();
    } catch (error) {
      console.error(
        'Could not distinguish the requirement comment',
        error instanceof Error ? error.message : 'unknown',
      );
    }
  } catch (error) {
    console.error(
      'Could not comment on a post that missed the rules',
      error instanceof Error ? error.message : 'unknown',
    );
  }
}
