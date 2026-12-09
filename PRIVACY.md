# Privacy policy

Post Check is a tool that runs inside Reddit. It tells a person whether their account meets a community's posting rules. This policy describes what the app does with that information.

## Who can use it

Anyone who can open the community menu item, or the pinned checker post, can run a check on their own account. Moderators of a community where the app is installed can change the thresholds, pin the checker post, and view the three counters.

## What the app reads

When someone runs a check, the app reads that person's Reddit account, for that request only:

- the date the account was created
- post karma (link karma) and comment karma
- whether Reddit reports a verified email, and only if a moderator turned that rule on
- karma in that community, and only if a moderator set a community-karma minimum above zero

When a moderator turns on comments for new posts that fall short, the app reads the same fields for the post's author. It does not read the post body to decide the result.

The app does not read modmail, the mod log, or a person's messages.

## What the app stores

The app stores three numbers in Reddit-hosted Redis for that installation:

- how many checks have been run
- how many passed
- how many failed

It does not store usernames, account ages, karma, email status, or the text of a result. A logged-out attempt is not counted.

Thresholds and the optional note are install settings kept by Reddit for that community. They are not copied into Redis.

If the comment setting is on, a comment left on a post is stored by Reddit as a comment. Uninstalling the app does not delete comments already made.

## What leaves Reddit

Nothing. The app does not use HTTP fetch, external servers, analytics, or a language model. The result is shown in Reddit to the person who asked, or written back as a Reddit comment. It is not copied anywhere else.

## How long data lasts

The counters live with the installation. Uninstalling the app removes it from the community. Moderators can uninstall it at any time from the community's app settings. Reddit may keep the install settings and any comments under Reddit's own retention.

## Contact

Questions about this app can be sent to the app developer through Reddit. This app is not operated by Reddit, and this policy is not Reddit's privacy policy.
