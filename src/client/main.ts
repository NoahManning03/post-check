import './styles.css';

type CheckOutcome = 'pass' | 'fail' | 'login' | 'error';

type CheckResponse = {
  outcome: CheckOutcome;
  title: string;
  lines: string[];
  note: string;
};

const button = required<HTMLButtonElement>('#check');
const result = required<HTMLDivElement>('#result');
const buttonLabel = 'Check';

button.addEventListener('click', () => {
  void runCheck();
});

async function runCheck(): Promise<void> {
  button.disabled = true;
  button.textContent = 'Checking…';
  result.replaceChildren(paragraph('Checking…'));
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const payload: unknown = await response.json();
    render(isCheckResponse(payload) ? payload : errorResponse());
  } catch {
    render(errorResponse());
  } finally {
    button.disabled = false;
    button.textContent = buttonLabel;
    result.focus();
  }
}

function render(view: CheckResponse): void {
  result.replaceChildren();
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

function paragraph(text: string): HTMLParagraphElement {
  const node = document.createElement('p');
  node.textContent = text;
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
