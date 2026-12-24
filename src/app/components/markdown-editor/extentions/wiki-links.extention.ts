import { Completion, CompletionContext, CompletionResult, startCompletion } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { EditorState, Extension, Facet, Prec } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  ViewUpdate,
  keymap,
} from '@codemirror/view';
import { WikiLinkResolver, parseWikiLinks, tidy } from '../../../utils/wikilinks';

/**
 * Page links in the editor: type [[ and pick a page.
 *   - autocomplete of existing pages (the part you pick is written for you)
 *   - links are coloured: existing pages normally, missing pages dashed
 *   - Ctrl/Cmd+click on a link opens that page
 */

export interface WikiLinkSettings {
  /** Knows which pages exist. Null until the page list has loaded. */
  resolver: WikiLinkResolver | null;
  /** The page being edited, so it isn't offered as a link to itself. */
  currentPageId: string | null;
  open: (pageId: string) => void;
}

const nothing: WikiLinkSettings = { resolver: null, currentPageId: null, open: () => undefined };

export const wikiLinkSettings = Facet.define<WikiLinkSettings, WikiLinkSettings>({
  combine: (values) => values.at(-1) ?? nothing,
});

const CODE_NODES = /^(FencedCode|CodeBlock|InlineCode|CodeText)$/;

/** Is this position inside code? A [[ there is just text. */
function inCode(state: EditorState, pos: number): boolean {
  const cursor = syntaxTree(state).cursorAt(pos, 1);
  do {
    if (CODE_NODES.test(cursor.name)) return true;
  } while (cursor.parent());
  return false;
}

// ---------------------------------------------------------------------------
// Autocomplete
// ---------------------------------------------------------------------------

/** Added to the editor's autocomplete sources (see markdownSupport). */
export function wikiLinkCompletions(context: CompletionContext): CompletionResult | null {
  const { resolver, currentPageId } = context.state.facet(wikiLinkSettings);
  if (!resolver) return null;

  const typed = context.matchBefore(/\[\[[^[\]|\n]*$/);
  if (!typed || inCode(context.state, typed.from)) return null;

  const from = typed.from + 2;
  const query = context.state.sliceDoc(from, context.pos);

  const options: Completion[] = resolver.suggest(query, { excludeId: currentPageId }).map(({ page, folderPath }) => ({
    label: tidy(page.title) || 'Untitled',
    detail: folderPath,
    type: 'page',
    apply: (view: EditorView, _completion: Completion, start: number, end: number) =>
      writePageLink(view, resolver.linkTextFor(page), start, end),
  }));

  // The list is already filtered and sorted by the resolver
  return { from, options, filter: false };
}

/** Writes the chosen link, and steps over a closing ]] that is already there. */
function writePageLink(
  view: EditorView,
  link: { target: string; label: string | null },
  from: number,
  to: number,
): void {
  const inner = link.label ? `${link.target}|${link.label}` : link.target;

  // Picking a page inside an existing link replaces the old name instead of adding to it
  const line = view.state.doc.lineAt(to);
  const rest = /^[^[\]\n|]*(?=\]\])/.exec(line.text.slice(to - line.from));
  const end = rest ? to + rest[0].length : to;
  const closed = view.state.sliceDoc(end, end + 2) === ']]';

  const insert = closed ? inner : `${inner}]]`;
  view.dispatch({
    changes: { from, to: end, insert },
    selection: { anchor: from + insert.length + (closed ? 2 : 0) },
    userEvent: 'input.complete',
  });
}

// ---------------------------------------------------------------------------
// Colouring links
// ---------------------------------------------------------------------------

function makeMatcher(): MatchDecorator {
  return new MatchDecorator({
    regexp: /\[\[([^[\]\n]+?)\]\]/g,
    decorate: (add, from, to, match, view) => {
      if (view.state.sliceDoc(from - 1, from) === '\\' || inCode(view.state, from)) return;

      const inner = match[1];
      const bar = inner.indexOf('|');
      const target = tidy(bar === -1 ? inner : inner.slice(0, bar));
      if (!target) return;

      const { resolver } = view.state.facet(wikiLinkSettings);
      if (!resolver) {
        add(from, to, Decoration.mark({ class: 'cm-wikilink' }));
        return;
      }
      const page = resolver.resolve(target);
      add(
        from,
        to,
        Decoration.mark(
          page
            ? { class: 'cm-wikilink', attributes: { title: `Ctrl+click to open “${page.title}”` } }
            : { class: 'cm-wikilink cm-wikilink-missing', attributes: { title: 'No page with this name yet' } },
        ),
      );
    },
  });
}

const colourLinks = ViewPlugin.fromClass(
  class {
    private readonly matcher = makeMatcher();
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = this.matcher.createDeco(view);
    }

    update(update: ViewUpdate): void {
      const settingsChanged =
        update.startState.facet(wikiLinkSettings) !== update.state.facet(wikiLinkSettings);
      // The syntax tree is built a little after typing; colours are checked again when it changes
      const treeChanged = syntaxTree(update.state) !== syntaxTree(update.startState);
      this.decorations =
        settingsChanged || treeChanged
          ? this.matcher.createDeco(update.view)
          : this.matcher.updateDeco(update, this.decorations);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

// ---------------------------------------------------------------------------
// Typing
// ---------------------------------------------------------------------------

/** Typing the second [ writes the closing ]] too and opens the list of pages. */
const closePair = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== '[' || from !== to) return false;
  const before = view.state.sliceDoc(from - 2, from);
  if (before.slice(-1) !== '[' || before[0] === '\\') return false;
  if (view.state.sliceDoc(from, from + 2) === ']]' || inCode(view.state, from)) return false;
  if (!view.state.facet(wikiLinkSettings).resolver) return false;

  view.dispatch({
    changes: { from, insert: '[]]' },
    selection: { anchor: from + 1 },
    userEvent: 'input.type',
  });
  queueMicrotask(() => startCompletion(view));
  return true;
});

/** Backspace inside an empty [[]] removes the whole pair. */
const removeEmptyPair = keymap.of([
  {
    key: 'Backspace',
    run: (view) => {
      const { from, to } = view.state.selection.main;
      if (from !== to) return false;
      if (view.state.sliceDoc(from - 2, from + 2) !== '[[]]') return false;
      view.dispatch({ changes: { from: from - 2, to: from + 2 }, selection: { anchor: from - 2 }, userEvent: 'delete' });
      return true;
    },
  },
]);

// ---------------------------------------------------------------------------
// Opening links
// ---------------------------------------------------------------------------

const openWithModifier = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) return false;
    const { resolver, open } = view.state.facet(wikiLinkSettings);
    if (!resolver) return false;

    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos == null || inCode(view.state, pos)) return false;

    const line = view.state.doc.lineAt(pos);
    for (const link of parseWikiLinks(line.text)) {
      if (pos < line.from + link.from || pos > line.from + link.to) continue;
      const page = resolver.resolve(link.target);
      if (!page) return false;
      event.preventDefault();
      open(page.id);
      return true;
    }
    return false;
  },
});

export function wikiLinks(settings: WikiLinkSettings): Extension {
  return [
    wikiLinkSettings.of(settings),
    colourLinks,
    closePair,
    Prec.high(removeEmptyPair),
    openWithModifier,
  ];
}
