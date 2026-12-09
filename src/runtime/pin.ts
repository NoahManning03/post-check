import { context, reddit } from '@devvit/web/server';
import { EntrypointHeight } from '@devvit/protos/json/reddit/devvit/post/v1/post.js';
import { redditUrl } from '../check/requirements.ts';

const CHECKER_TITLE = 'Can I post here?';

export async function createCheckerPost(): Promise<{ url: string; pinned: boolean }> {
  const post = await reddit.submitCustomPost({
    title: CHECKER_TITLE,
    subredditName: context.subredditName,
    entry: 'default',
    sendreplies: false,
    textFallback: {
      text: 'Open the community menu and choose Can I post here? to see if your account meets the posting rules. The Check button works in the Reddit app and on new Reddit.',
    },
    styles: {
      height: EntrypointHeight.SHORT,
      heightPixels: 216,
      backgroundColor: '#FFFFFFFF',
      backgroundColorDark: '#1A1A1BFF',
    },
  });

  let pinned = false;
  try {
    await post.sticky();
    pinned = true;
  } catch (error) {
    console.error('Could not pin the checker post', error instanceof Error ? error.message : 'unknown');
  }

  return { url: postLink(post.url, post.permalink), pinned };
}

function postLink(url: string, permalink: string): string {
  if (url.startsWith('https://')) return url;
  return redditUrl(permalink || url);
}
