/** Whole days used for account age. */
export const MS_PER_DAY = 86_400_000;

/** Account age above this is clamped. About 100 years. */
export const MAX_ACCOUNT_AGE_DAYS = 36_500;

/** Karma thresholds above this are clamped. */
export const MAX_KARMA = 100_000_000;

/** Moderator note stored with the install settings. */
export const MAX_NOTE_LENGTH = 500;

/** Toasts longer than this, or with several lines, open a form instead. */
export const TOAST_MAX = 200;

export type RequirementSettings = {
  minAccountAgeDays: number;
  minTotalKarma: number;
  minPostKarma: number;
  minCommentKarma: number;
  minSubredditKarma: number;
  requireVerifiedEmail: boolean;
};

export type InstallSettings = RequirementSettings & {
  customMessage: string;
  commentOnFail: boolean;
};

export type UserSnapshot = {
  /** Whole days since the account was created. Negative spans are treated as 0. */
  accountAgeDays: number;
  postKarma: number;
  commentKarma: number;
  /**
   * Post karma plus comment karma in this community.
   * null when the lookup did not return a number.
   */
  subredditKarma: number | null;
  /**
   * null when the caller could not tell.
   * The Devvit user getter uses `false` when the field is missing, so a runtime
   * caller that only has the getter cannot pass null.
   */
  hasVerifiedEmail: boolean | null;
};

export type GapKind =
  | 'accountAge'
  | 'totalKarma'
  | 'postKarma'
  | 'commentKarma'
  | 'subredditKarma'
  | 'verifiedEmail';

export type Gap = {
  kind: GapKind;
  shortfall: number;
  message: string;
};

export type UnavailableKind = 'subredditKarma' | 'verifiedEmail';

export type Evaluation = {
  /** True when no rule that could be checked was missed. An unknown rule does not fail the account. */
  pass: boolean;
  gaps: Gap[];
  unavailable: UnavailableKind[];
};

export type CheckOutcome = 'pass' | 'fail' | 'login' | 'error';

export type CheckView = {
  outcome: CheckOutcome;
  title: string;
  lines: string[];
  note: string;
};

export type Presented =
  | { kind: 'toast'; text: string; appearance: 'success' | 'neutral' }
  | { kind: 'form'; title: string; body: string };

export function defaultInstallSettings(): InstallSettings {
  return {
    minAccountAgeDays: 0,
    minTotalKarma: 0,
    minPostKarma: 0,
    minCommentKarma: 0,
    minSubredditKarma: 0,
    requireVerifiedEmail: false,
    customMessage: '',
    commentOnFail: false,
  };
}

export function accountAgeDays(createdAt: Date, now: Date): number {
  const created = createdAt.getTime();
  const current = now.getTime();
  if (!Number.isFinite(created) || !Number.isFinite(current)) return 0;
  const elapsed = current - created;
  if (elapsed <= 0) return 0;
  return Math.floor(elapsed / MS_PER_DAY);
}

/**
 * Sum of community post and comment karma.
 * null when neither number was returned, so a failed lookup is not treated as zero.
 */
export function combineSubredditKarma(
  fromPosts: number | undefined,
  fromComments: number | undefined,
): number | null {
  const posts = finiteOrUndefined(fromPosts);
  const comments = finiteOrUndefined(fromComments);
  if (posts === undefined && comments === undefined) return null;
  return (posts ?? 0) + (comments ?? 0);
}

/**
 * Devvit trigger JSON may send the account type as the proto number 3
 * or the enum name ACCOUNT_TYPE_APP.
 */
export function isAppAccount(accountType: unknown): boolean {
  return accountType === 3 || accountType === 'ACCOUNT_TYPE_APP';
}

/** True when the author name matches this app's slug or the app account username. */
export function isOwnApp(authorName: string, hints: readonly string[]): boolean {
  const name = authorName.trim().toLowerCase();
  if (!name) return false;
  return hints.some((hint) => hint.trim().toLowerCase() === name);
}

export function parseThreshold(value: unknown, max: number): number {
  const parsed = readWholeNumber(value);
  if (parsed === undefined || parsed < 0) return 0;
  if (parsed > max) return max;
  return parsed;
}

const THRESHOLD_FIELDS = [
  'minAccountAgeDays',
  'minTotalKarma',
  'minPostKarma',
  'minCommentKarma',
  'minSubredditKarma',
] as const;

/**
 * True when a threshold key is present and is not a usable whole number.
 * Missing, null, and blank values are unset, not invalid.
 * A value above the cap is still usable: the check clamps it and keeps the rule on.
 */
export function hasUnreadableThreshold(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const record = raw as Record<string, unknown>;
  for (const key of THRESHOLD_FIELDS) {
    if (!Object.hasOwn(record, key)) continue;
    const value = record[key];
    if (value === undefined || value === null || value === '') continue;
    const parsed = readWholeNumber(value);
    if (parsed === undefined || parsed < 0) return true;
  }
  return false;
}

/** Error string when a settings form value is not a usable threshold. Undefined values are allowed. */
export function thresholdError(value: unknown, max: number): string | null {
  if (value === undefined || value === '') return null;
  const parsed = readWholeNumber(value);
  if (parsed === undefined || parsed < 0) return 'Enter a whole number, 0 or higher.';
  if (parsed > max) return `Enter a number up to ${max.toLocaleString('en-US')}.`;
  return null;
}

export function noteError(value: unknown): string | null {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.includes('\0')) return 'Enter plain text.';
  if (value.length > MAX_NOTE_LENGTH) return `Keep this under ${MAX_NOTE_LENGTH} characters.`;
  return null;
}

export function parseNote(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.replaceAll('\0', '').trim();
  if (trimmed.length <= MAX_NOTE_LENGTH) return trimmed;
  return trimmed.slice(0, MAX_NOTE_LENGTH).trim();
}

export function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

export function parseInstallSettings(raw: unknown): InstallSettings {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    minAccountAgeDays: parseThreshold(record['minAccountAgeDays'], MAX_ACCOUNT_AGE_DAYS),
    minTotalKarma: parseThreshold(record['minTotalKarma'], MAX_KARMA),
    minPostKarma: parseThreshold(record['minPostKarma'], MAX_KARMA),
    minCommentKarma: parseThreshold(record['minCommentKarma'], MAX_KARMA),
    minSubredditKarma: parseThreshold(record['minSubredditKarma'], MAX_KARMA),
    requireVerifiedEmail: parseBoolean(record['requireVerifiedEmail'], false),
    customMessage: parseNote(record['customMessage']),
    commentOnFail: parseBoolean(record['commentOnFail'], false),
  };
}

export function evaluateRequirements(user: UserSnapshot, rules: RequirementSettings): Evaluation {
  const gaps: Gap[] = [];
  const unavailable: UnavailableKind[] = [];
  const postKarma = asCount(user.postKarma);
  const commentKarma = asCount(user.commentKarma);
  const age = asCount(user.accountAgeDays);

  if (rules.minAccountAgeDays > 0) {
    const missing = shortfall(age, rules.minAccountAgeDays);
    if (missing > 0) {
      gaps.push({
        kind: 'accountAge',
        shortfall: missing,
        message: missing === 1 ? 'Account needs 1 more day' : `Account needs ${missing} more days`,
      });
    }
  }

  if (rules.minTotalKarma > 0) {
    const missing = shortfall(postKarma + commentKarma, rules.minTotalKarma);
    if (missing > 0) {
      gaps.push({
        kind: 'totalKarma',
        shortfall: missing,
        message: karmaGap(missing, 'total karma'),
      });
    }
  }

  if (rules.minPostKarma > 0) {
    const missing = shortfall(postKarma, rules.minPostKarma);
    if (missing > 0) {
      gaps.push({
        kind: 'postKarma',
        shortfall: missing,
        message: karmaGap(missing, 'post karma'),
      });
    }
  }

  if (rules.minCommentKarma > 0) {
    const missing = shortfall(commentKarma, rules.minCommentKarma);
    if (missing > 0) {
      gaps.push({
        kind: 'commentKarma',
        shortfall: missing,
        message: karmaGap(missing, 'comment karma'),
      });
    }
  }

  if (rules.minSubredditKarma > 0) {
    if (user.subredditKarma === null || !Number.isFinite(user.subredditKarma)) {
      unavailable.push('subredditKarma');
    } else {
      const missing = shortfall(user.subredditKarma, rules.minSubredditKarma);
      if (missing > 0) {
        gaps.push({
          kind: 'subredditKarma',
          shortfall: missing,
          message: karmaGap(missing, 'karma in this community'),
        });
      }
    }
  }

  if (rules.requireVerifiedEmail) {
    if (user.hasVerifiedEmail === null) {
      unavailable.push('verifiedEmail');
    } else if (!user.hasVerifiedEmail) {
      gaps.push({
        kind: 'verifiedEmail',
        shortfall: 1,
        message: 'Verify the email on your Reddit account',
      });
    }
  }

  return { pass: gaps.length === 0, gaps, unavailable };
}

export function checkLines(evaluation: Evaluation): string[] {
  const lines: string[] = [];
  if (evaluation.pass) {
    lines.push(
      evaluation.unavailable.length === 0
        ? "You meet this community's posting requirements."
        : 'You meet the requirements that could be checked.',
    );
  }
  for (const gap of evaluation.gaps) lines.push(gap.message);
  for (const item of evaluation.unavailable) {
    lines.push(
      item === 'subredditKarma'
        ? 'Karma in this community could not be checked.'
        : 'Verified email could not be checked.',
    );
  }
  return lines;
}

export function checkView(evaluation: Evaluation, note: string): CheckView {
  return {
    outcome: evaluation.pass ? 'pass' : 'fail',
    title: evaluation.pass ? 'You can post here' : 'Not yet',
    lines: checkLines(evaluation),
    note: parseNote(note),
  };
}

export function loginView(): CheckView {
  return {
    outcome: 'login',
    title: 'Log in',
    lines: ['Log in, then choose Can I post here? again.'],
    note: '',
  };
}

export function errorView(): CheckView {
  return {
    outcome: 'error',
    title: 'Could not check',
    lines: ['Could not check right now. Try again in a minute.'],
    note: '',
  };
}

/**
 * Shown when the install settings could not be read.
 * The all-zero defaults are only for a fresh install, not for a failed read.
 */
export function unreadSettingsView(): CheckView {
  return errorView();
}

export function toastText(view: CheckView): string {
  const parts = [...view.lines];
  if (view.note) parts.push(view.note);
  return parts.join(' · ');
}

export function formBody(view: CheckView): string {
  const parts = [...view.lines];
  if (view.note) parts.push(view.note);
  return parts.join('\n');
}

/** The Check button counts. Re-opening that result in expanded mode does not. */
export function shouldRecordCheck(body: unknown): boolean {
  if (!body || typeof body !== 'object') return true;
  return (body as { record?: unknown }).record !== false;
}

export function presentCheck(view: CheckView): Presented {
  const text = toastText(view);
  const useForm = view.lines.length > 2 || text.length > TOAST_MAX || view.note.includes('\n');
  if (useForm) return { kind: 'form', title: view.title, body: formBody(view) };
  return {
    kind: 'toast',
    text,
    appearance: view.outcome === 'pass' ? 'success' : 'neutral',
  };
}

const COMMENT_LIMIT = 1_500;

/** Comment left on a post that missed a rule. Does not include the author's name. */
export function failureComment(view: CheckView): string {
  const parts = [
    'This community asks for a few account requirements before a post stays up.',
    '',
    view.lines.map((line) => `- ${line}`).join('\n'),
  ];
  if (view.note) parts.push('', view.note);
  parts.push(
    '',
    'Post Check left this note so you can see the gap without messaging the mods. It does not remove posts. AutoModerator or a moderator may still remove a post that falls short.',
  );
  const text = parts.join('\n');
  if (text.length <= COMMENT_LIMIT) return text;
  return `${text.slice(0, COMMENT_LIMIT - 1).trimEnd()}…`;
}

export type StatsCounts = {
  checks: number;
  passes: number;
  fails: number;
};

export function parseCount(value: string | undefined): number {
  if (value === undefined || !/^\d+$/.test(value)) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function countsFromHash(hash: Record<string, string | undefined>): StatsCounts {
  return {
    checks: parseCount(hash['checks']),
    passes: parseCount(hash['passes']),
    fails: parseCount(hash['fails']),
  };
}

export function formatStats(counts: StatsCounts): string {
  return `Checks run: ${counts.checks} · Passes: ${counts.passes} · Fails: ${counts.fails}`;
}

export function redditUrl(permalink: string): string {
  if (permalink.startsWith('https://')) return permalink;
  if (permalink.startsWith('/')) return `https://www.reddit.com${permalink}`;
  return `https://www.reddit.com/${permalink}`;
}

function karmaGap(missing: number, unit: string): string {
  return `Need ${missing} more ${unit}`;
}

function shortfall(have: number, need: number): number {
  return Math.max(0, need - have);
}

function asCount(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return value;
}

function finiteOrUndefined(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value;
}

function readWholeNumber(value: unknown): number | undefined {
  // Some settings reads wrap a single value in a one-element list.
  // A longer or nested list is not a threshold.
  if (Array.isArray(value)) {
    if (value.length !== 1 || Array.isArray(value[0])) return undefined;
    value = value[0];
  }
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return undefined;
}
