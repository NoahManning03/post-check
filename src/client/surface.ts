/** Key in devvit.json `post.entrypoints` for the full check result. */
export const EXPANDED_ENTRY = 'expanded';

/** Label on the inline button that opens the expanded entry. */
export const EXPAND_LABEL = 'See full result';

/**
 * A single result line at or under this length fits under the title and
 * Check button in the 216px inline card. Longer text, several lines, or the
 * moderator note open in expanded mode instead of scrolling inside the feed.
 */
export const INLINE_LINE_MAX = 72;

export type ResultView = {
  title: string;
  lines: string[];
  note: string;
};

export type InlinePresentation = {
  /** One short line under the Check button. */
  outcome: string;
  /** True when the gap list or note is left for the expanded entry. */
  offerExpanded: boolean;
};

export function inlinePresentation(view: ResultView): InlinePresentation {
  const onlyLine = view.lines.length === 1 ? (view.lines[0] ?? '') : '';
  const note = view.note.trim();
  const fits = note.length === 0 && onlyLine.length > 0 && onlyLine.length <= INLINE_LINE_MAX;
  if (fits) return { outcome: onlyLine, offerExpanded: false };
  return {
    outcome: view.title,
    offerExpanded: view.lines.length > 0 || note.length > 0,
  };
}
