# Post Check

Post Check is a moderation tool for Reddit communities that gate posts by account age or karma. After a moderator installs it, anyone in the community can open the community menu and choose **Can I post here?** The app tells them whether they meet the rules, and, when they do not, how far short they are. There is nothing to configure before that works. Every threshold starts at zero, so an install does not block anyone.

It is meant for mid-size communities that already remove new or low-karma posts with AutoModerator, and that spend time answering "why was my post removed?" in modmail. Post Check does not remove posts. Moderators copy the same numbers they already use in AutoModerator. Members can check before they post, or read a comment on a post that fell short.

The Devvit app name in `devvit.json` is `post-check`. That name matches the current app-name rules. `can-i-post` is the fallback if Reddit rejects `post-check` when the app is first uploaded. This repository has not been uploaded or published.

## What people see

Members open the community menu and choose **Can I post here?** A short pass is a toast, such as "You meet this community's posting requirements." A longer result, or one with several gaps, opens a form so the lines are readable. Examples:

- Account needs 12 more days
- Need 40 more comment karma

A moderator can also choose **Pin Can I post here?** That creates a custom post, pins it in the first free sticky slot, and opens it. The post is a short card with one **Check** button. The button checks the person who is viewing the post, not the person who pinned it. Running the menu item again creates another post.

**Post Check stats** shows three numbers to moderators: checks run, passes, and fails. Those counts include menu checks, Check-button checks, and the optional comment-on-submit check. They do not include a logged-out attempt.

## Permissions

The app asks only for what the check needs.

| Permission | Why |
| --- | --- |
| Reddit API, as the installed app account | Read the account that asked for a check, create and pin the checker post, and leave the optional comment. Installing the app adds its account as a moderator so pin and comment are possible. |
| Redis | Three counters for this installation: checks, passes, and fails. |
| HTTP fetch | Off. The app does not contact any server outside Reddit. |
| Payments, media uploads, realtime | Off. Not used. |

The checker post is submitted as the app account. The optional comment is also submitted as the app account, then distinguished when that call succeeds.

## Data handling

Nothing leaves Reddit. A check is computed when someone asks for it and is not written down as a profile. Redis stores only the three counters. It does not store usernames, account ages, karma, email status, or the text of a result.

The optional note and the thresholds are install settings, kept by Reddit with the installation. A comment the app leaves on a post is a normal Reddit comment.

See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## How to configure

Install the app, then open its install settings. Every setting has a default, so the menu check works if you change nothing. Fill in the numbers that match the community's AutoModerator rules.

- **Minimum account age (days).** Default 0. Whole days since the account was created.
- **Minimum total karma.** Default 0. Post karma plus comment karma. Award karma is not included.
- **Minimum post karma.** Default 0. Link karma.
- **Minimum comment karma.** Default 0.
- **Minimum karma in this community.** Default 0. Post karma plus comment karma in this community. Leave at 0 until a playtest shows the lookup returns a real number. While it is 0, the app does not call that API.
- **Require a verified email.** Default off. Leave it off until a playtest shows a verified account passes and an unverified account fails. See the uncertainty below.
- **Note shown with the result.** Optional. A link to the rules wiki is a good fit. 500 characters max.
- **Comment when a new post falls short.** Default off. When on, a new post whose author misses a rule gets one comment that lists the gap. The app still does not remove the post.

A threshold of 0, and the email switch off, means that rule is not applied. A missing or invalid stored value is treated as off, so a bad save does not start failing everyone.

## What the check uses

The pure check is `evaluateRequirements` in `src/check/requirements.ts`. It compares a snapshot of the account with the install settings.

| Rule | Reddit field in Devvit 0.15.7 |
| --- | --- |
| Account age | `User.createdAt` |
| Post karma | `User.linkKarma` |
| Comment karma | `User.commentKarma` |
| Total karma | `linkKarma + commentKarma` |
| Karma in this community | `User.getUserKarmaFromCurrentSubreddit()`, which returns `fromPosts` and `fromComments`. The app adds them. |
| Verified email | `User.hasVerifiedEmail` |

The PostSubmit event's author object is not enough for this. It has one `karma` number and no created date, no post/comment split, and no verified-email flag. When the comment setting is on, the app loads the author with `getUserByUsername`. When the setting is off, that trigger returns without a Reddit call.

If community karma or verified email was requested but the value is unknown, the account is not failed for that rule. The result says it could not be checked. The Devvit user class sets `hasVerifiedEmail` to `false` when the API field is missing (`data.hasVerifiedEmail ?? false`), so the app cannot tell "missing" from "not verified" on that getter. That is why the email setting ships off.

Community karma, from the client docs: the caller must be a moderator of the community to read someone else's karma there, unless the caller is that same person. The app account is a moderator after install. Whether a member's own Check uses the app's moderator permission or the member's permission has to be confirmed in a playtest.

Total karma does not include award karma. If AutoModerator is using a combined score that includes awards, the two numbers will not match.

## Playtest and publish

Use Node.js 24 or newer (`nvm use` reads `.nvmrc`). Do this from a machine that is logged into Reddit. Do not publish from an environment that has no Reddit login. This copy has not been uploaded.

```bash
npm install
npx devvit login
npx devvit playtest r/your_test_subreddit
```

`your_test_subreddit` must be a community you moderate with fewer than 200 members. The `r/` prefix is optional. You can also run `npm run dev -- r/your_test_subreddit`, which is the same playtest command.

Check types, tests, and the build before you upload:

```bash
npm run type-check
npm test
npm run build
```

Upload a private version, then submit it for public App Directory review:

```bash
npx devvit upload
npx devvit publish --public
```

`npx devvit publish` without `--public` submits an unlisted version. `--public` is what makes the app installable from the directory after Reddit approves it. Publishing uploads the source, including this README, for review.

### What to verify in a live playtest

- With every setting left at the default, **Can I post here?** says the account meets the requirements, for a member and for a moderator.
- The community menu shows **Can I post here?** to logged-in members. Devvit 0.15 only allows `forUserType` `user` or `moderator`. This app uses `user`. Confirm whether moderators see that item too, and what a logged-out person sees. A logged-out check is told to log in and is not counted.
- Set an age and a comment-karma threshold you know you miss. The result should say "Account needs N more days" and "Need N more comment karma", with N equal to the gap. A short result is a toast. A longer one opens a form: the text is in the description and again in the details box, so it remains visible if the client hides one of them.
- Set a threshold you already pass, including an exact match, and confirm a pass.
- Turn on community karma. Compare `fromPosts + fromComments` with the karma shown for that account in the community. Try it from the menu as a non-mod member, and from a new post with the comment setting on. If the lookup errors, the result should say community karma could not be checked, and the account should not fail that rule.
- Turn on verified email only after comparing `hasVerifiedEmail` for one verified account and one unverified account. If every account is false, leave the setting off. The SDK reports false when the field is absent.
- **Pin Can I post here?** creates a post by the app account, pins it, and the Check button returns the viewer's own result. The card stays short. Confirm the result is readable and that the button can be used with a keyboard and a screen reader.
- Old Reddit shows the text fallback, not the button.
- With **Comment when a new post falls short** off, a new post gets no comment from the app.
- With it on, a post that misses a rule gets one friendly comment and is not removed by this app. A post that passes gets no comment. The app's own checker post does not get a fail comment. If both sticky slots are full, the post is still created and the toast says it could not be pinned.
- **Post Check stats** increases checks, and passes or fails, and does not list any username.
- Confirm the app makes no request to a host outside Reddit.

## For reviewers

- Server entry: `src/index.ts`, built to `dist/server/index.cjs`
- Post web view: `src/client/`, built to `dist/client`. One button, no remote assets
- Config: `devvit.json`
- The requirement check is a pure function in `src/check/requirements.ts`, covered by `src/check/requirements.test.ts`
- No HTTP allow-list, no payments, no language model
- Redis keys are the `stats` hash fields `checks`, `passes`, and `fails`
- The app does not remove, approve, or ban
