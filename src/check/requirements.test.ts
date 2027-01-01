import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  MAX_ACCOUNT_AGE_DAYS,
  MAX_KARMA,
  accountAgeDays,
  checkView,
  combineSubredditKarma,
  countsFromHash,
  defaultInstallSettings,
  evaluateRequirements,
  failureComment,
  formatStats,
  isAppAccount,
  isOwnApp,
  noteError,
  parseInstallSettings,
  presentCheck,
  redditUrl,
  thresholdError,
  unreadSettingsView,
  type InstallSettings,
  type UserSnapshot,
} from './requirements.ts';

const NOW = new Date('2026-12-09T12:00:00.000Z');

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
}

function user(overrides: Partial<UserSnapshot> = {}): UserSnapshot {
  return {
    accountAgeDays: 400,
    postKarma: 100,
    commentKarma: 100,
    subredditKarma: 50,
    hasVerifiedEmail: true,
    ...overrides,
  };
}

function rules(overrides: Partial<InstallSettings> = {}): InstallSettings {
  return { ...defaultInstallSettings(), ...overrides };
}

describe('account age', () => {
  it('counts whole days and ignores a partial day', () => {
    assert.equal(accountAgeDays(daysAgo(12), NOW), 12);
    assert.equal(accountAgeDays(new Date(NOW.getTime() - 12 * 86_400_000 + 1), NOW), 11);
    assert.equal(accountAgeDays(new Date(NOW.getTime() + 60_000), NOW), 0);
    assert.equal(accountAgeDays(new Date(Number.NaN), NOW), 0);
  });
});

describe('evaluateRequirements', () => {
  it('passes everyone when every rule is off', () => {
    const result = evaluateRequirements(
      user({
        accountAgeDays: 0,
        postKarma: 0,
        commentKarma: -20,
        subredditKarma: null,
        hasVerifiedEmail: false,
      }),
      rules(),
    );
    assert.equal(result.pass, true);
    assert.deepEqual(result.gaps, []);
    assert.deepEqual(result.unavailable, []);
  });

  it('names the exact shortfall from the request examples', () => {
    const result = evaluateRequirements(
      user({ accountAgeDays: 18, postKarma: 10, commentKarma: 10 }),
      rules({ minAccountAgeDays: 30, minCommentKarma: 50 }),
    );
    assert.equal(result.pass, false);
    assert.deepEqual(
      result.gaps.map((gap) => gap.message),
      ['Account needs 12 more days', 'Need 40 more comment karma'],
    );
    assert.equal(result.gaps[0]?.shortfall, 12);
    assert.equal(result.gaps[1]?.shortfall, 40);
  });

  it('uses singular day and karma wording at one', () => {
    const result = evaluateRequirements(
      user({ accountAgeDays: 1, commentKarma: 4, postKarma: 0 }),
      rules({ minAccountAgeDays: 2, minCommentKarma: 5, minPostKarma: 1, minTotalKarma: 5 }),
    );
    assert.deepEqual(
      result.gaps.map((gap) => gap.message),
      [
        'Account needs 1 more day',
        'Need 1 more total karma',
        'Need 1 more post karma',
        'Need 1 more comment karma',
      ],
    );
  });

  it('adds post and comment karma for the total, and keeps negative karma', () => {
    const result = evaluateRequirements(
      user({ postKarma: 20, commentKarma: -5 }),
      rules({ minTotalKarma: 30, minCommentKarma: 10 }),
    );
    assert.deepEqual(
      result.gaps.map((gap) => [gap.kind, gap.shortfall, gap.message]),
      [
        ['totalKarma', 15, 'Need 15 more total karma'],
        ['commentKarma', 15, 'Need 15 more comment karma'],
      ],
    );
  });

  it('passes an account that meets every enabled rule exactly', () => {
    const result = evaluateRequirements(
      user({ accountAgeDays: 30, postKarma: 5, commentKarma: 50, subredditKarma: 8, hasVerifiedEmail: true }),
      rules({
        minAccountAgeDays: 30,
        minTotalKarma: 55,
        minPostKarma: 5,
        minCommentKarma: 50,
        minSubredditKarma: 8,
        requireVerifiedEmail: true,
      }),
    );
    assert.equal(result.pass, true);
    assert.deepEqual(checkView(result, '').lines, ["You meet this community's posting requirements."]);
  });

  it('does not fail a missing subreddit-karma or email lookup', () => {
    const result = evaluateRequirements(
      user({ subredditKarma: null, hasVerifiedEmail: null }),
      rules({ minSubredditKarma: 10, requireVerifiedEmail: true }),
    );
    assert.equal(result.pass, true);
    assert.deepEqual(result.unavailable, ['subredditKarma', 'verifiedEmail']);
    const view = checkView(result, '');
    assert.deepEqual(view.lines, [
      'You meet the requirements that could be checked.',
      'Karma in this community could not be checked.',
      'Verified email could not be checked.',
    ]);
  });

  it('fails a known unverified email and a short community-karma total', () => {
    const result = evaluateRequirements(
      user({ subredditKarma: 3, hasVerifiedEmail: false }),
      rules({ minSubredditKarma: 10, requireVerifiedEmail: true }),
    );
    assert.equal(result.pass, false);
    assert.deepEqual(
      result.gaps.map((gap) => gap.message),
      ['Need 7 more karma in this community', 'Verify the email on your Reddit account'],
    );
  });

  it('treats a non-finite karma figure as zero', () => {
    const result = evaluateRequirements(
      user({ postKarma: Number.NaN, commentKarma: 0 }),
      rules({ minPostKarma: 4 }),
    );
    assert.equal(result.gaps[0]?.message, 'Need 4 more post karma');
  });
});

describe('subreddit karma and app accounts', () => {
  it('sums community karma only when a number came back', () => {
    assert.equal(combineSubredditKarma(11, 7), 18);
    assert.equal(combineSubredditKarma(0, 0), 0);
    assert.equal(combineSubredditKarma(4, undefined), 4);
    assert.equal(combineSubredditKarma(undefined, undefined), null);
    assert.equal(combineSubredditKarma(Number.NaN, undefined), null);
  });

  it('recognizes an app account from the numeric code or the enum name', () => {
    assert.equal(isAppAccount(3), true);
    assert.equal(isAppAccount('ACCOUNT_TYPE_APP'), true);
    assert.equal(isAppAccount(1), false);
    assert.equal(isAppAccount('ACCOUNT_TYPE_USER'), false);
    assert.equal(isAppAccount(undefined), false);
  });

  it('matches this app by slug or username and ignores a member', () => {
    assert.equal(isOwnApp('Post-Check', ['post-check']), true);
    assert.equal(isOwnApp('u/post-check', ['post-check']), false);
    assert.equal(isOwnApp('alice', ['post-check', 'PostCheckApp']), false);
    assert.equal(isOwnApp('PostCheckApp', ['post-check', 'PostCheckApp']), true);
  });
});

describe('unread install settings', () => {
  it('reports an error instead of a pass when the thresholds were not loaded', () => {
    const view = unreadSettingsView();
    assert.equal(view.outcome, 'error');
    assert.equal(view.title, 'Could not check');
    assert.deepEqual(view.lines, ['Could not check right now. Try again in a minute.']);
    assert.equal(view.lines.includes("You meet this community's posting requirements."), false);
  });

  it('does not replace a failed settings read with the all-zero defaults', () => {
    const root = new URL('../../', import.meta.url);
    const settings = readFileSync(new URL('src/runtime/settings.ts', root), 'utf8');
    const check = readFileSync(new URL('src/runtime/check.ts', root), 'utf8');
    const comment = readFileSync(new URL('src/runtime/comment.ts', root), 'utf8');
    assert.equal(settings.includes('defaultInstallSettings'), false);
    assert.match(settings, /SETTINGS_READ_TIMEOUT_MS/);
    assert.match(settings, /readSettingsPayload\(values\)/);
    assert.match(settings, /return null;/);
    assert.match(check, /if \(!install\) return unreadSettingsView\(\);/);
    assert.match(comment, /if \(!install \|\| !install\.commentOnFail\) return;/);
  });
});

describe('install settings', () => {
  it('defaults a missing or junk payload to off', () => {
    assert.deepEqual(parseInstallSettings(undefined), defaultInstallSettings());
    assert.deepEqual(
      parseInstallSettings({
        minAccountAgeDays: -3,
        minTotalKarma: 1.5,
        minPostKarma: 'nope',
        minCommentKarma: '40',
        minSubredditKarma: MAX_KARMA + 5,
        requireVerifiedEmail: 'yes',
        customMessage: '  rules  ',
        commentOnFail: 'true',
      }),
      {
        ...defaultInstallSettings(),
        minCommentKarma: 40,
        minSubredditKarma: MAX_KARMA,
        customMessage: 'rules',
        commentOnFail: true,
      },
    );
  });

  it('unwraps a one-element threshold list and ignores a longer or nested list', () => {
    assert.equal(parseInstallSettings({ minCommentKarma: [5] }).minCommentKarma, 5);
    assert.equal(parseInstallSettings({ minCommentKarma: ['5'] }).minCommentKarma, 5);
    assert.equal(parseInstallSettings({ minCommentKarma: [5, 6] }).minCommentKarma, 0);
    assert.equal(parseInstallSettings({ minCommentKarma: [[5]] }).minCommentKarma, 0);
    assert.equal(parseInstallSettings({ minAccountAgeDays: ['12'] }).minAccountAgeDays, 12);
    assert.equal(thresholdError([5], MAX_KARMA), null);
    assert.equal(thresholdError(['5'], MAX_KARMA), null);
  });

  it('rejects a bad threshold and accepts a blank one', () => {
    assert.equal(thresholdError(undefined, MAX_KARMA), null);
    assert.equal(thresholdError('', MAX_ACCOUNT_AGE_DAYS), null);
    assert.equal(thresholdError(0, MAX_KARMA), null);
    assert.equal(thresholdError('12', MAX_ACCOUNT_AGE_DAYS), null);
    assert.equal(thresholdError(-1, MAX_KARMA), 'Enter a whole number, 0 or higher.');
    assert.equal(thresholdError(1.2, MAX_KARMA), 'Enter a whole number, 0 or higher.');
    assert.match(thresholdError(MAX_KARMA + 1, MAX_KARMA) ?? '', /Enter a number up to/);
  });

  it('limits the moderator note to 500 characters', () => {
    assert.equal(noteError(undefined), null);
    assert.equal(noteError('See the wiki'), null);
    assert.equal(noteError('x'.repeat(501)), 'Keep this under 500 characters.');
    assert.equal(parseInstallSettings({ customMessage: `  ${'a'.repeat(600)}  ` }).customMessage.length, 500);
  });
});

describe('presenting a result', () => {
  it('uses a success toast for a short pass', () => {
    const view = checkView(evaluateRequirements(user(), rules({ minCommentKarma: 10 })), '');
    const presented = presentCheck(view);
    assert.equal(presented.kind, 'toast');
    if (presented.kind === 'toast') {
      assert.equal(presented.appearance, 'success');
      assert.equal(presented.text, "You meet this community's posting requirements.");
    }
  });

  it('uses a toast for one or two short gaps', () => {
    const view = checkView(
      evaluateRequirements(user({ accountAgeDays: 18, commentKarma: 10 }), rules({
        minAccountAgeDays: 30,
        minCommentKarma: 50,
      })),
      '',
    );
    const presented = presentCheck(view);
    assert.deepEqual(presented, {
      kind: 'toast',
      appearance: 'neutral',
      text: 'Account needs 12 more days · Need 40 more comment karma',
    });
  });

  it('opens a form when the result is long or has a line break', () => {
    const view = checkView(
      evaluateRequirements(
        user({ accountAgeDays: 0, postKarma: 0, commentKarma: 0, subredditKarma: 0, hasVerifiedEmail: false }),
        rules({
          minAccountAgeDays: 30,
          minPostKarma: 10,
          minCommentKarma: 10,
          requireVerifiedEmail: true,
        }),
      ),
      'Read the rules:\nhttps://www.reddit.com/r/example/wiki/rules',
    );
    const presented = presentCheck(view);
    assert.equal(presented.kind, 'form');
    if (presented.kind === 'form') {
      assert.equal(presented.title, 'Not yet');
      assert.match(presented.body, /Account needs 30 more days/);
      assert.match(presented.body, /Need 10 more post karma/);
      assert.match(presented.body, /Verify the email on your Reddit account/);
      assert.match(presented.body, /wiki\/rules/);
    }
  });
});

describe('failure comment and stats', () => {
  it('explains the gap without naming the author or removing the post', () => {
    const view = checkView(
      evaluateRequirements(user({ commentKarma: 10 }), rules({ minCommentKarma: 50 })),
      'Rules: https://www.reddit.com/r/example/wiki/rules',
    );
    const text = failureComment(view);
    assert.match(text, /Need 40 more comment karma/);
    assert.match(text, /does not remove posts/);
    assert.match(text, /wiki\/rules/);
    assert.equal(text.includes('u/'), false);
  });

  it('formats the three counters and ignores junk redis values', () => {
    const counts = countsFromHash({ checks: '12', passes: '9', fails: '3', extra: 'nope' });
    assert.equal(formatStats(counts), 'Checks run: 12 · Passes: 9 · Fails: 3');
    assert.deepEqual(countsFromHash({ checks: '-1', passes: '1.5' }), {
      checks: 0,
      passes: 0,
      fails: 0,
    });
  });

  it('builds an absolute reddit url from a permalink', () => {
    assert.equal(redditUrl('/r/example/comments/abc'), 'https://www.reddit.com/r/example/comments/abc');
    assert.equal(redditUrl('https://www.reddit.com/r/example'), 'https://www.reddit.com/r/example');
  });
});
