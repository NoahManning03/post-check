import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { shouldRecordCheck } from '../check/requirements.ts';
import {
  EXPANDED_ENTRY,
  INLINE_LINE_MAX,
  inlinePresentation,
  type ResultView,
} from './surface.ts';

function view(overrides: Partial<ResultView> = {}): ResultView {
  return {
    title: 'You can post here',
    lines: ["You meet this community's posting requirements."],
    note: '',
    ...overrides,
  };
}

describe('inlinePresentation', () => {
  it('keeps a single short line on the inline card', () => {
    const pass = inlinePresentation(view());
    assert.equal(pass.offerExpanded, false);
    assert.equal(pass.outcome, "You meet this community's posting requirements.");
    assert.equal(pass.outcome.length <= INLINE_LINE_MAX, true);

    const gap = inlinePresentation(
      view({ title: 'Not yet', lines: ['Need 40 more comment karma'] }),
    );
    assert.equal(gap.offerExpanded, false);
    assert.equal(gap.outcome, 'Need 40 more comment karma');
  });

  it('moves several gap lines and the moderator note to expanded mode', () => {
    const gaps = inlinePresentation(
      view({
        title: 'Not yet',
        lines: ['Account needs 12 more days', 'Need 40 more comment karma', 'Need 10 more post karma'],
      }),
    );
    assert.equal(gaps.offerExpanded, true);
    assert.equal(gaps.outcome, 'Not yet');
    assert.equal(gaps.outcome.includes('comment karma'), false);

    const note = 'See the rules: https://www.reddit.com/r/example/wiki/rules';
    const withNote = inlinePresentation(view({ note }));
    assert.equal(withNote.offerExpanded, true);
    assert.equal(withNote.outcome, 'You can post here');
    assert.equal(withNote.outcome.includes(note), false);

    const longNote = inlinePresentation(view({ title: 'Not yet', lines: ['Need 1 more post karma'], note: 'x'.repeat(500) }));
    assert.equal(longNote.offerExpanded, true);
    assert.equal(longNote.outcome, 'Not yet');
    assert.equal(longNote.outcome.includes('x'.repeat(40)), false);
  });

  it('keeps a short login or error line inline', () => {
    const login = inlinePresentation(
      view({ title: 'Log in', lines: ['Log in, then choose Can I post here? again.'] }),
    );
    assert.equal(login.offerExpanded, false);
    assert.equal(login.outcome, 'Log in, then choose Can I post here? again.');

    const error = inlinePresentation(
      view({ title: 'Could not check', lines: ['Could not check right now. Try again in a minute.'] }),
    );
    assert.equal(error.offerExpanded, false);
    assert.equal(error.outcome, 'Could not check right now. Try again in a minute.');
  });
});

describe('shouldRecordCheck', () => {
  it('counts a Check click and skips the expanded re-display', () => {
    assert.equal(shouldRecordCheck(undefined), true);
    assert.equal(shouldRecordCheck(null), true);
    assert.equal(shouldRecordCheck({}), true);
    assert.equal(shouldRecordCheck({ record: true }), true);
    assert.equal(shouldRecordCheck({ record: false }), false);
  });
});

describe('inline entry contract', () => {
  const root = new URL('../../', import.meta.url);
  const config = JSON.parse(readFileSync(new URL('devvit.json', root), 'utf8')) as {
    post: { entrypoints: Record<string, { entry?: string; styles?: { height?: number } }> };
  };
  const css = readFileSync(new URL('src/client/styles.css', root), 'utf8');
  const client = readFileSync(new URL('src/client/main.ts', root), 'utf8');

  it('adds an expanded entry without locking it to the inline height', () => {
    assert.equal(config.post.entrypoints['default']?.entry, 'index.html');
    assert.equal(config.post.entrypoints['default']?.styles?.height, 216);
    assert.equal(config.post.entrypoints[EXPANDED_ENTRY]?.entry, 'expanded.html');
    assert.equal(config.post.entrypoints[EXPANDED_ENTRY]?.styles?.height, undefined);
    const index = readFileSync(new URL('src/client/index.html', root), 'utf8');
    const expanded = readFileSync(new URL('src/client/expanded.html', root), 'utf8');
    assert.match(index, /data-entry="default"/);
    assert.match(index, /mode-inline/);
    assert.match(expanded, /data-entry="expanded"/);
    assert.match(expanded, /mode-expanded/);
  });

  it('does not trap feed scrolling in the inline stylesheet or client', () => {
    assert.equal(css.includes('overflow: scroll'), false);
    assert.equal(css.includes('overflow:scroll'), false);
    assert.equal(css.includes('touch-action'), false);
    assert.equal(css.includes('overscroll-behavior'), false);
    assert.equal(/#result\s*\{[^}]*overflow\s*:\s*(auto|scroll)/.test(css), false);
    assert.deepEqual(css.match(/overflow:\s*auto/g), ['overflow: auto']);
    assert.match(css, /\.mode-expanded main[\s\S]*overflow:\s*auto/);
    assert.match(css, /\.mode-inline[\s\S]*overflow:\s*visible/);
    assert.equal(client.includes('preventDefault'), false);
    assert.equal(client.includes('touchmove'), false);
    assert.match(client, /from '@devvit\/web\/client'/);
    assert.match(client, /requestExpandedMode\(event, EXPANDED_ENTRY/);
    assert.match(client, /inlinePresentation/);
    assert.match(client, /EXPAND_LABEL/);
  });
});
