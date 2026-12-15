import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import type {
  MenuItemRequest,
  OnPostSubmitRequest,
  SettingsValidationRequest,
  SettingsValidationResponse,
  TriggerResponse,
  UiResponse,
} from '@devvit/web/shared';
import { Hono } from 'hono';
import {
  MAX_ACCOUNT_AGE_DAYS,
  MAX_KARMA,
  noteError,
  presentCheck,
  shouldRecordCheck,
  thresholdError,
  type Presented,
} from './check/requirements.ts';
import { maybeCommentOnFail } from './runtime/comment.ts';
import { checkViewer } from './runtime/check.ts';
import { createCheckerPost } from './runtime/pin.ts';
import { statsText } from './runtime/stats.ts';

const app = new Hono();

app.post('/api/check', async (c) => {
  const body: unknown = await c.req.json().catch(() => ({}));
  const view = await checkViewer({ record: shouldRecordCheck(body) });
  return c.json(view);
});

app.post('/internal/menu/check', async (c) => {
  await c.req.json<MenuItemRequest>();
  const view = await checkViewer();
  return c.json<UiResponse>(toUi(presentCheck(view)));
});

app.post('/internal/menu/pin-check-post', async (c) => {
  await c.req.json<MenuItemRequest>();
  try {
    const created = await createCheckerPost();
    return c.json<UiResponse>({
      showToast: {
        text: created.pinned
          ? 'Pinned "Can I post here?" to the community.'
          : 'Created the post. Pin it from the post menu if it is not at the top.',
        appearance: created.pinned ? 'success' : 'neutral',
      },
      navigateTo: created.url,
    });
  } catch (error) {
    console.error('Could not create the checker post', error instanceof Error ? error.message : 'unknown');
    return c.json<UiResponse>({
      showToast: {
        text: 'Could not create the post. Try again in a minute.',
        appearance: 'neutral',
      },
    });
  }
});

app.post('/internal/menu/stats', async (c) => {
  await c.req.json<MenuItemRequest>();
  const text = await statsText();
  return c.json<UiResponse>({
    showToast: { text, appearance: 'neutral' },
  });
});

app.post('/internal/form/check-result', async (c) => {
  await c.req.json().catch(() => ({}));
  return c.json<UiResponse>({});
});

app.post('/internal/triggers/on-post-submit', async (c) => {
  const event = await c.req.json<OnPostSubmitRequest>();
  try {
    await maybeCommentOnFail(event);
  } catch (error) {
    console.error('Post submit check failed', error instanceof Error ? error.message : 'unknown');
  }
  return c.json<TriggerResponse>({});
});

app.post('/internal/settings/validate-age', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(validationBody(thresholdError(value, MAX_ACCOUNT_AGE_DAYS)));
});

app.post('/internal/settings/validate-total-karma', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(validationBody(thresholdError(value, MAX_KARMA)));
});

app.post('/internal/settings/validate-post-karma', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(validationBody(thresholdError(value, MAX_KARMA)));
});

app.post('/internal/settings/validate-comment-karma', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(validationBody(thresholdError(value, MAX_KARMA)));
});

app.post('/internal/settings/validate-subreddit-karma', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(validationBody(thresholdError(value, MAX_KARMA)));
});

app.post('/internal/settings/validate-note', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<string>>();
  return c.json<SettingsValidationResponse>(validationBody(noteError(value)));
});

function validationBody(error: string | null): SettingsValidationResponse {
  if (error) return { success: false, error };
  return { success: true };
}

function toUi(presented: Presented): UiResponse {
  if (presented.kind === 'toast') {
    return {
      showToast: {
        text: presented.text,
        appearance: presented.appearance,
      },
    };
  }
  return {
    showForm: {
      name: 'checkResult',
      form: {
        title: presented.title,
        description: presented.body,
        acceptLabel: 'OK',
        cancelLabel: 'Close',
        fields: [
          {
            type: 'paragraph',
            name: 'result',
            label: 'Your result',
            defaultValue: presented.body,
            disabled: true,
          },
        ],
      },
    },
  };
}

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
