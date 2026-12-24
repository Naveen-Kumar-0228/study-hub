import { Service, signal } from '@angular/core';
import { startCompletion } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { FormatAction } from '../utils/interface';
import { applyFormat } from '../utils/helper';

@Service()
export class EditorCommandsService {
  private view: EditorView | null = null;

  readonly headingLabel = signal('Text');

  attach(view: EditorView): void {
    this.view = view;
    this.refresh();
  }

  detach(): void {
    this.view = null;
  }

  /** Re-reads the cursor line; call after the document or selection changes. */
  refresh(): void {
    const view = this.view;
    if (!view) return;
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    const match = /^\s*(#{1,6})\s/.exec(line.text);
    this.headingLabel.set(match ? `Heading ${match[1].length}` : 'Text');
  }

  format(action: FormatAction): void {
    const view = this.view;
    if (!view) return;

    const { from, to } = view.state.selection.main;
    const edit = applyFormat(action, view.state.doc.toString(), from, to);
    view.dispatch({
      changes: { from: edit.from, to: edit.to, insert: edit.insert },
      selection: { anchor: edit.selStart, head: edit.selEnd },
      userEvent: 'input',
    });
    view.focus();
  }

  selectedText(): string {
    const view = this.view;
    if (!view) return '';
    const { from, to } = view.state.selection.main;
    return view.state.sliceDoc(from, to);
  }

  /** Replaces the selection with a markdown link. */
  insertLink(text: string, url: string): void {
    const view = this.view;
    if (!view) return;

    const { from, to } = view.state.selection.main;
    const insert = `[${text}](${url})`;
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      userEvent: 'input',
    });
    view.focus();
  }

  /**
   * Starts a page link: writes [[ ]] around the selection (or an empty pair) and opens the list of pages.
   * Typing [[ by hand does the same.
   */
  insertPageLink(): void {
    const view = this.view;
    if (!view) return;

    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    view.dispatch({
      changes: { from, to, insert: `[[${selected}]]` },
      selection: selected
        ? { anchor: from + 2, head: from + 2 + selected.length }
        : { anchor: from + 2 },
      userEvent: 'input',
    });
    view.focus();
    startCompletion(view);
  }

  focus(): void {
    this.view?.focus();
  }
}
