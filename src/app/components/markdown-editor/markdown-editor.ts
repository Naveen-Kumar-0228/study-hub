import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { Compartment, EditorState, Extension, Prec, Transaction } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { editorTheme, markdownSupport } from './extentions/markdown.extention';
import { LinkDialog } from './link-dialog/link-dialog';
import { EditorPreview } from './editor-preview/editor-preview';
import { EditorToolbar } from './editor-toolbar/editor-toolbar';
import { EditorMode, LinkResult } from '../../utils/interface';
import { EditorCommandsService } from '../../services/editor-commands.service';
import { HlmResizableImports } from '@spartan-ng/helm/resizable';

@Component({
  imports: [EditorToolbar, EditorPreview, LinkDialog, HlmResizableImports],
  selector: 'app-markdown-editor',
  styleUrl: './markdown-editor.css',
  templateUrl: './markdown-editor.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EditorCommandsService],
})
export class MarkdownEditor {
  readonly value = model('');
  readonly readOnly = input(false);
  readonly mode = input<EditorMode>('split');

  protected readonly commands = inject(EditorCommandsService);

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('cm');
  private view: EditorView | null = null;
  private readonly editable = new Compartment();

  protected readonly linkOpen = signal(false);
  protected readonly linkText = signal('');

  protected readonly showToolbar = computed(() => !this.readOnly() && this.mode() !== 'read');
  protected readonly gridClass = computed(() =>
    this.mode() === 'split' ? 'grid gap-gutter-lg lg:grid-cols-2' : 'grid gap-gutter-lg',
  );

  constructor() {
    afterNextRender(() => this.createView());

    // The page changed the text from outside (loaded, restored): show it
    effect(() => {
      const next = this.value();
      const view = this.view;
      if (view && view.state.doc.toString() !== next) {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: next },
          annotations: Transaction.addToHistory.of(false),
        });
      }
    });

    effect(() => {
      const readOnly = this.readOnly();
      this.view?.dispatch({ effects: this.editable.reconfigure(this.editableExtension(readOnly)) });
    });

    // The editor is hidden in Read mode; measure again when it comes back
    effect(() => {
      if (this.mode() !== 'read') queueMicrotask(() => this.view?.requestMeasure());
    });
  }

  ngOnDestroy(): void {
    this.commands.detach();
    this.view?.destroy();
    this.view = null;
  }

  protected openLinkDialog(): void {
    this.linkText.set(this.commands.selectedText());
    this.linkOpen.set(true);
  }

  protected applyLink(link: LinkResult): void {
    this.linkOpen.set(false);
    this.commands.insertLink(link.text, link.url);
  }

  private createView(): void {
    const shortcut = (key: string, run: () => void) => ({
      key,
      run: () => {
        run();
        return true;
      },
    });

    const state = EditorState.create({
      doc: this.value(),
      extensions: [
        history(),
        markdownSupport(),
        editorTheme,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Page content', spellcheck: 'true' }),
        this.editable.of(this.editableExtension(this.readOnly())),
        Prec.high(
          keymap.of([
            shortcut('Mod-b', () => this.commands.format('bold')),
            shortcut('Mod-i', () => this.commands.format('italic')),
            shortcut('Mod-k', () => this.openLinkDialog()),
          ]),
        ),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const text = update.state.doc.toString();
            if (text !== this.value()) this.value.set(text);
          }
          if (update.docChanged || update.selectionSet) this.commands.refresh();
        }),
      ],
    });

    this.view = new EditorView({ state, parent: this.host().nativeElement });
    this.commands.attach(this.view);
  }

  private editableExtension(readOnly: boolean): Extension {
    return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
  }
}
