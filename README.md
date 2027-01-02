# Post Check

**Devvit app name:** `can-i-post`

Post Check is a moderation tool for Reddit communities that gate posts by account age or karma. It complements Reddit's native Poster Eligibility Guide. That guide covers Reddit's own posting requirements. Post Check lets moderators check the community-specific thresholds they already use, including karma earned in this community, and tells a member how far short they are.

After a moderator installs it, anyone in the community can open the community menu and choose **Can I post here?** The app tells them whether they meet the rules, and, when they do not, how far short they are. There is nothing to configure before that works: every threshold starts at zero, so a fresh install does not fail anyone. If the install settings cannot be read, the check says it could not check. It does not treat that failure as every rule being off.

It is meant for mid-size communities that already remove new or low-karma posts with AutoModerator and spend time answering "why was my post removed?" in modmail. Post Check does not remove posts. Moderators enter the same numbers they already use in AutoModerator, and members can check before they post.

- No external requests. HTTP fetch is disabled, and the app contacts no server outside Reddit.
- No AI. The app uses no language model.
- Only 3 aggregate counters stored: checks run, checks passed, and checks failed. No usernames or per-user data.

## Features for moderators

- **"Can I post here?" menu item (members).** Anyone in the community can check their own account against the community's rules from the subreddit menu. A pass says "You meet this community's posting requirements." A miss lists each gap, for example:
  - Account needs 12 more days
  - Need 40 more comment karma

  A short result appears as a toast. A longer result, or one with several gaps, opens a form so every line is readable.
- **"Pin Can I post here?" menu item (moderators).** Creates a post by the app account with a **Check** button, pins it in the first free sticky slot, and opens it. The button checks the person viewing the post, not the moderator who pinned it. The feed card is 216px tall and does not scroll. It shows the title, the Check button, and a short outcome line. When the result has several gap lines or the optional note, **See full result** opens that result in expanded mode, where it can scroll. Opening that view does not count as a second check. If both sticky slots are full, the post is still created and the toast says it could not be pinned.
- **Optional comment on new posts that fall short (off by default).** When turned on, a new post whose author misses a rule gets one comment from the app account explaining the gap. The post is not removed. Posts by app accounts, including the app's own checker post, are skipped.
- **"Post Check stats" menu item (moderators).** Shows three numbers: checks run, passes, and fails. Counts include menu checks, Check-button checks, and comment-on-submit checks. Logged-out attempts are not counted.

## Settings

Open the app's install settings in the community. Every setting has a default, so the check works if you change nothing.

| Setting | Default | What it does |
| --- | --- | --- |
| Minimum account age (days) | 0 | Whole days since the account was created. Capped at 36,500 (about 100 years). |
| Minimum total karma | 0 | Post karma plus comment karma. Award karma is not included. |
| Minimum post karma | 0 | Link karma, shown on Reddit as post karma. |
| Minimum comment karma | 0 | Comment karma across Reddit. |
| Minimum karma in this community | 0 | This community's own threshold: post karma plus comment karma earned here. While it is 0, the app does not look it up. |
| Require a verified email | Off | Fails accounts Reddit does not report as having a verified email. |
| Note shown with the result | Empty | Optional text shown with the result, such as a link to the rules wiki. 500 characters max. |
| Comment when a new post falls short | Off | One comment from the app on new posts whose author misses a rule. |

A threshold of 0, or the email switch off, means that rule is not applied. A missing, unset, or blank threshold is treated as off. An explicitly stored threshold that is not a whole number, or is negative, is unreadable: the check reports that it could not run, and the optional comment is skipped, so that bad value is not treated as the rule being off. A failed settings read is handled the same way. An invalid comment switch stays off.

Tested in a live playtest on the app's test subreddit: defaults pass, the pinned checker post works, a minimum account age of 36,500 gives "Account needs 36500 more days", and the stats menu shows the three counters.

## Permissions

| Permission | Why |
| --- | --- |
| Reddit API, as the installed app account | Read the account that asked for a check, create and pin the checker post, and leave the optional comment. Installing the app adds its account as a moderator so pin and comment are possible. |
| Redis | Three counters for this installation: checks, passes, and fails. |
| HTTP fetch | Off. The app does not contact any server outside Reddit. |
| Payments, media uploads, realtime | Off. Not used. |

## Data handling

Nothing leaves Reddit. A check is computed when someone asks for it and is not written down as a profile. Redis stores only the three aggregate counters. It does not store usernames, account ages, karma, email status, or the text of a result.

The optional note and the thresholds are install settings, kept by Reddit with the installation. A comment the app leaves on a post is a normal Reddit comment.

See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## What the check uses

The check is a pure function, `evaluateRequirements` in `src/check/requirements.ts`, covered by unit tests.

| Rule | Reddit field in Devvit 0.15.7 |
| --- | --- |
| Account age | `User.createdAt` |
| Post karma | `User.linkKarma` |
| Comment karma | `User.commentKarma` |
| Total karma | `linkKarma + commentKarma` |
| Karma in this community | `User.getUserKarmaFromCurrentSubreddit()` (`fromPosts` + `fromComments`) |
| Verified email | `User.hasVerifiedEmail` |

Notes:

- If community karma or verified email is requested but the value is unknown, the account is not failed for that rule, and the result says it could not be checked. The Devvit user class reports `hasVerifiedEmail` as `false` when the field is missing, so the email setting ships off.
- Total karma does not include award karma. If AutoModerator uses a combined score that includes awards, the two numbers will not match.
- The PostSubmit event's author object has one `karma` number and no created date, so when the comment setting is on, the app loads the author with `getUserByUsername`. When it is off, the trigger returns without a Reddit call.

## Development

Use Node.js 24 or newer (`nvm use` reads `.nvmrc`).

```bash
npm install
npx devvit login
npm run type-check
npm test
npm run build
npx devvit playtest        # uses the dev subreddit in devvit.json
npx devvit upload          # private version
npx devvit publish --public  # submit for public App Directory review
```

`npm run type-check` checks the server with the default TypeScript config and the post with `tsconfig.client.json`. The client config sets the `browser` condition so `@devvit/web/client` resolves to the web-view build.

## For reviewers

- App name: `can-i-post` (display name: Post Check)
- Server entry: `src/index.ts`, built to `dist/server/index.cjs`
- Post web view: `src/client/`, built to `dist/client`. `index.html` is the inline `default` entry and `expanded.html` is the `expanded` entry. No remote fonts, scripts, or CSS
- **Inline and expanded.** The feed uses the `default` entry at 216px. It shows the title, the Check button, and one short outcome line. It does not set `overflow: auto` or `overflow: scroll` on that card. When the gap list or the note would be taller than the card, **See full result** calls `requestExpandedMode` for the `expanded` entry. The expanded view may scroll. It shows every gap line and the note. A short result, such as one gap or a pass with no note, stays on the inline card.
- Config: `devvit.json`
- No HTTP allow-list, no external requests, no payments, no AI or language model
- Redis keys: the `stats` hash fields `checks`, `passes`, and `fails` (aggregate counters only)
- The app does not remove, approve, or ban
