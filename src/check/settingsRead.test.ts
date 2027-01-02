import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultInstallSettings } from './requirements.ts';
import {
  isSettingsPayload,
  readSettingsPayload,
  SETTINGS_READ_TIMEOUT_MS,
  withTimeout,
} from './settingsRead.ts';

describe('settings payload', () => {
  it('treats an empty object as a fresh install', () => {
    assert.equal(isSettingsPayload({}), true);
    assert.deepEqual(readSettingsPayload({}), defaultInstallSettings());
  });

  it('rejects null, undefined, arrays, and other non-objects', () => {
    for (const value of [null, undefined, [], [5], ['5'], 5, '5', true]) {
      assert.equal(isSettingsPayload(value), false);
      assert.equal(readSettingsPayload(value), null);
    }
  });

  it('keeps a threshold that arrived as a one-element list', () => {
    assert.equal(readSettingsPayload({ minCommentKarma: [5] })?.minCommentKarma, 5);
    assert.equal(readSettingsPayload({ minCommentKarma: ['5'] })?.minCommentKarma, 5);
    assert.equal(readSettingsPayload({ minCommentKarma: '40' })?.minCommentKarma, 40);
    assert.equal(readSettingsPayload({ minCommentKarma: 0 })?.minCommentKarma, 0);
  });

  it('refuses an explicitly invalid threshold instead of turning the rule off', () => {
    for (const value of ['nope', 1.5, -3, [5, 6], [[5]], '04']) {
      assert.equal(readSettingsPayload({ minCommentKarma: value }), null);
    }
    assert.equal(readSettingsPayload({ minAccountAgeDays: -1 }), null);
    assert.equal(readSettingsPayload({ minPostKarma: '' })?.minPostKarma, 0);
    assert.equal(readSettingsPayload({ minPostKarma: null })?.minPostKarma, 0);
  });

  it('does not turn the optional comment on because a boolean is invalid', () => {
    const parsed = readSettingsPayload({ commentOnFail: 'yes', requireVerifiedEmail: 'yes' });
    assert.equal(parsed?.commentOnFail, false);
    assert.equal(parsed?.requireVerifiedEmail, false);
  });
});

describe('settings read timeout', () => {
  it('uses a three second limit', () => {
    assert.equal(SETTINGS_READ_TIMEOUT_MS, 3000);
  });

  it('returns the settings when the read finishes in time', async () => {
    const started = Date.now();
    const value = await withTimeout(Promise.resolve({ minCommentKarma: 5 }), SETTINGS_READ_TIMEOUT_MS);
    assert.deepEqual(value, { minCommentKarma: 5 });
    assert.equal(Date.now() - started < 1000, true);
  });

  it('times out a read that does not finish', async () => {
    await assert.rejects(() => withTimeout(new Promise(() => undefined), 20), /timed out/);
  });

  it('clears the timer when the read fails', async () => {
    const started = Date.now();
    await assert.rejects(() => withTimeout(Promise.reject(new Error('unavailable')), 3000), /unavailable/);
    assert.equal(Date.now() - started < 1000, true);
  });
});
