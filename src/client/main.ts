import { addWebViewModeListener, getWebViewMode, requestExpandedMode } from '@devvit/web/client';
import './styles.css';
import {
  EXPAND_LABEL,
  EXPANDED_ENTRY,
  inlinePresentation,
  type ResultView,
} from './surface.ts';

type CheckOutcome = 'pass' | 'fail' | 'login' | 'error';

type CheckResponse = ResultView & {
  outcome: CheckOutcome;
};

type SurfaceMode = 'inline' | 'expanded';

const button = required<HTMLButtonElement>('#check');
const result = required<HTMLDivElement>('#result');
const buttonLabel = 'Check';

let mode: SurfaceMode = readMode();
let latest: CheckResponse | null = null;
let busy = false;

applyMode(mode);
addWebViewModeListener(() => followHostMode());
window.addEventListener('focus', () => followHostMode());

button.addEventListener('click', () => {
  void runCheck(true);
});

// The expanded entry opens from See full result, after the inline Check
// already counted. Load the same result again without a second count.
if (document.documentElement.dataset.entry === 'expanded') {
  void runCheck(false);
}

function readMode(): SurfaceMode {
  // The expanded entry is only opened from requestExpandedMode. The feed
  // entry follows the host, including when Reddit itself expands that post.
  if (document.documentElement.dataset.entry === 'expanded') return 'expanded';
  try {
    return getWebViewMode() === 'expanded' ? 'expanded' : 'inline';
  } catch {
    return 'inline';
  }
}

function applyMode(next: SurfaceMode): void {
  mode = next;
  document.documentElement.classList.toggle('mode-inline', next === 'inline');
  document.documentElement.classList.toggle('mode-expanded', next === 'expanded');
}

function followHostMode(): void {
  const next = readMode();
  if (next === mode) return;
  applyMode(next);
  if (latest) render(latest);
}

async function runCheck(record: boolean): Promise<void> {
  if (busy) return;
  busy = true;
  button.disabled = true;
  button.textContent = 'Checking…';
  showStatus('Checking…');
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ record }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const payload: unknown = await response.json();
    render(isCheckResponse(payload) ? payload : errorResponse());
  } catch {
    render(errorResponse());
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent = buttonLabel;
    result.focus({ preventScroll: true });
  }
}

function openExpanded(event: MouseEvent): void {
  try {
    requestExpandedMode(event, EXPANDED_ENTRY, { title: 'Can I post here?' });
  } catch (error) {
    console.error('Could not open the full result', error);
  }
}

function render(view: CheckResponse): void {
  latest = view;
  removeExpand();
  result.replaceChildren();
  if (mode === 'expanded') {
    renderFull(view);
    return;
  }
  const presentation = inlinePresentation(view);
  const outcome = paragraph(presentation.outcome);
  outcome.className = presentation.offerExpanded ? 'outcome single' : 'outcome wrap';
  result.append(outcome);
  if (!presentation.offerExpanded) return;
  const expand = actionButton(EXPAND_LABEL, openExpanded, 'secondary');
  expand.id = 'expand';
  expand.classList.add('wide');
  result.parentElement?.append(expand);
}

function renderFull(view: CheckResponse): void {
  const title = paragraph(view.title);
  title.className = 'outcome';
  result.append(title);
  if (view.lines.length > 0) {
    const list = document.createElement('ul');
    for (const line of view.lines) {
      const item = document.createElement('li');
      item.textContent = line;
      list.append(item);
    }
    result.append(list);
  }
  if (view.note) {
    const note = paragraph(view.note);
    note.className = 'note';
    result.append(note);
  }
}

function showStatus(text: string): void {
  removeExpand();
  result.replaceChildren(paragraph(text));
}

function removeExpand(): void {
  document.querySelector('#expand')?.remove();
}

function paragraph(text: string): HTMLParagraphElement {
  const node = document.createElement('p');
  node.textContent = text;
  return node;
}

function actionButton(
  label: string,
  onClick: (event: MouseEvent) => void,
  kind?: 'secondary',
): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  if (kind) node.className = kind;
  node.addEventListener('click', onClick);
  return node;
}

function errorResponse(): CheckResponse {
  return {
    outcome: 'error',
    title: 'Could not check',
    lines: ['Could not check right now. Try again in a minute.'],
    note: '',
  };
}

function isCheckResponse(value: unknown): value is CheckResponse {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const outcome = record['outcome'];
  const lines = record['lines'];
  return (
    (outcome === 'pass' || outcome === 'fail' || outcome === 'login' || outcome === 'error') &&
    typeof record['title'] === 'string' &&
    Array.isArray(lines) &&
    lines.every((line) => typeof line === 'string') &&
    typeof record['note'] === 'string'
  );
}

function required<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}
