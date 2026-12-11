import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

/**
 * Markdown (with GitHub-style tables, strikethrough and task lists)
 * plus syntax colors. Colors are CSS variables, so light and dark follow the app theme.
 */
const highlightStyle = HighlightStyle.define([
  {
    tag: [t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6],
    fontWeight: '700',
    color: 'var(--primary)',
  },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: 'var(--muted-foreground)' },
  { tag: [t.link, t.url], color: 'var(--primary)', textDecoration: 'underline' },
  { tag: t.monospace, color: 'var(--chart-3)' },
  { tag: t.quote, color: 'var(--muted-foreground)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.contentSeparator, t.list], color: 'var(--muted-foreground)' },
]);

export function markdownSupport(): Extension {
  return [markdown({ codeLanguages: languages }), syntaxHighlighting(highlightStyle)];
}

/** Editor chrome: colors from the app theme, mono font from the design tokens. */
export const editorTheme: Extension = EditorView.theme({
  '&': {
    color: 'var(--foreground)',
    backgroundColor: 'var(--card)',
    borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
  '.cm-content': { fontSize: '13px', padding: '12px 0', caretColor: 'var(--primary)' },
  '.cm-line': { padding: '0 16px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--primary)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    {
      background: 'color-mix(in oklab, var(--primary) 22%, transparent)',
    },
  '.cm-activeLine': { backgroundColor: 'transparent' },
});
