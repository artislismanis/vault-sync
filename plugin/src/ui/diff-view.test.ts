import { describe, expect, it } from 'vitest';
import type { DiffLine } from '../merge/linediff';
import { renderDiffLines } from './diff-view';

// No DOM in the test environment (node, no jsdom): a minimal stand-in for the
// four Obsidian element helpers diff-view.ts uses, serialised to a string.
class FakeEl {
  cls = '';
  tag = 'div';
  parts: (string | FakeEl)[] = [];
  createDiv(o: { cls: string }): FakeEl {
    const el = new FakeEl();
    el.cls = o.cls;
    this.parts.push(el);
    return el;
  }
  createSpan(o: { cls: string; text: string }): FakeEl {
    const el = new FakeEl();
    el.tag = 'span';
    el.cls = o.cls;
    el.parts.push(o.text);
    this.parts.push(el);
    return el;
  }
  setText(text: string): void {
    this.parts = [text];
  }
  appendText(text: string): void {
    this.parts.push(text);
  }
  html(): string {
    const inner = this.parts.map((p) => (typeof p === 'string' ? p : p.html())).join('');
    return this.cls ? `<${this.tag} class="${this.cls}">${inner}</${this.tag}>` : inner;
  }
}

const render = (diff: DiffLine[]): string[] => {
  const pane = new FakeEl();
  renderDiffLines(pane as unknown as HTMLElement, diff);
  return pane.parts.map((p) => (p as FakeEl).html());
};

describe('renderDiffLines', () => {
  it('wraps only the changed characters of a paired line in mark spans', () => {
    const rows = render([
      { kind: 'del', text: 'the quick brown fox' },
      { kind: 'add', text: 'the quick lazy fox' },
    ]);
    expect(rows).toEqual([
      '<div class="vault-sync-diff-del">the quick <span class="vault-sync-diff-mark">brown</span> fox</div>',
      '<div class="vault-sync-diff-add">the quick <span class="vault-sync-diff-mark">lazy</span> fox</div>',
    ]);
  });

  it('renders unpaired, ctx and gap lines as plain text rows', () => {
    const rows = render([
      { kind: 'ctx', text: 'same' },
      { kind: 'del', text: 'only deleted' },
      { kind: 'gap', text: '⋯ 4 unchanged lines' },
    ]);
    expect(rows).toEqual([
      '<div class="vault-sync-diff-ctx">same</div>',
      '<div class="vault-sync-diff-del">only deleted</div>',
      '<div class="vault-sync-diff-gap">⋯ 4 unchanged lines</div>',
    ]);
  });

  it('keeps the space placeholder for empty lines, marked or not', () => {
    const rows = render([
      { kind: 'ctx', text: '' },
      { kind: 'del', text: '' },
      { kind: 'add', text: '' },
    ]);
    expect(rows).toEqual([
      '<div class="vault-sync-diff-ctx"> </div>',
      '<div class="vault-sync-diff-del"> </div>',
      '<div class="vault-sync-diff-add"> </div>',
    ]);
  });

  it('shows a whole-line change (no spans) for a dissimilar pair', () => {
    expect(
      render([
        { kind: 'del', text: 'old' },
        { kind: 'add', text: 'new' },
      ]),
    ).toEqual([
      '<div class="vault-sync-diff-del">old</div>',
      '<div class="vault-sync-diff-add">new</div>',
    ]);
  });
});
