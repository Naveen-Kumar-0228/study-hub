import { basicSetup } from 'codemirror';
import {
  autocompletion,
  Completion,
  CompletionContext,
  CompletionResult,
  completionKeymap,
  clearSnippet,
  nextSnippetField,
  prevSnippetField,
  snippetCompletion,
} from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { wikiLinkCompletions } from './wiki-links.extention';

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
  {
    tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.operatorKeyword, t.moduleKeyword],
    color: 'var(--md-code-keyword)',
  },
  {
    tag: [t.string, t.docString, t.character, t.attributeValue, t.regexp],
    color: 'var(--md-code-string)',
  },
  { tag: [t.number, t.bool, t.null, t.atom, t.literal], color: 'var(--md-code-number)' },
  {
    tag: [t.function(t.variableName), t.definition(t.function(t.variableName)), t.typeName, t.className, t.tagName],
    color: 'var(--md-code-title)',
  },
  {
    tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
    color: 'var(--md-code-comment)',
    fontStyle: 'italic',
  },
  { tag: [t.variableName, t.propertyName, t.attributeName], color: 'var(--md-code-variable)' },
]);

function activeCodeBlock(context: CompletionContext): { language: string; lineNumber: number } | null {
  const currentLine = context.state.doc.lineAt(context.pos);
  let openLanguage = '';
  let openLine = 0;

  for (let lineNumber = 1; lineNumber <= currentLine.number; lineNumber++) {
    const text = context.state.doc.line(lineNumber).text;
    const fence = /^\s*```+\s*([A-Za-z0-9_-]*)\s*$/.exec(text);
    if (!fence) continue;

    if (openLine === 0) {
      openLanguage = fence[1].toLowerCase();
      openLine = lineNumber;
    } else if (lineNumber !== openLine && fence[1] === '') {
      openLine = 0;
      openLanguage = '';
    }
  }

  return openLine > 0 && openLine < currentLine.number
    ? { language: openLanguage, lineNumber: openLine }
    : null;
}

function identifiersInCodeBlock(context: CompletionContext, codeBlock: { language: string; lineNumber: number }): Completion[] {
  const openLine = context.state.doc.line(codeBlock.lineNumber);
  const blockText = context.state.doc.sliceString(openLine.to + 1, context.pos);
  const names = new Set<string>();

  const addName = (name: string, detail: string) => {
    const cleanName = name.trim().replace(/[,:].*$/, '').trim();
    if (/^[A-Za-z_$][\w$]*$/.test(cleanName)) {
      names.add(`${cleanName}\0${detail}`);
    }
  };

  if (['javascript', 'typescript', 'jsx', 'tsx'].includes(codeBlock.language)) {
    for (const match of blockText.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) {
      addName(match[1], 'Local variable');
    }

    for (const match of blockText.matchAll(/\b(?:function\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*(?:async\s*)?=>)/g)) {
      addName(match[1] || match[2], 'Function');
    }

    for (const match of blockText.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g)) {
      addName(match[1], 'Class');
    }

    for (const match of blockText.matchAll(/\b(?:const|let|var)\s*\{\s*([^}]]+)\}/g)) {
      for (const part of match[1].split(',')) {
        addName(part.trim().split(':')[0].split(/\s+as\s+/)[0].split('=')[0], 'Destructured variable');
      }
    }
  } else if (['python', 'py'].includes(codeBlock.language)) {
    for (const match of blockText.matchAll(/^\s*(?:def\s+([A-Za-z_]\w*)|class\s+([A-Za-z_]\w*)|([A-Za-z_]\w*)\s*=)/gm)) {
      addName(match[1] || match[2] || match[3], match[1] ? 'Function' : match[2] ? 'Class' : 'Variable');
    }
    for (const match of blockText.matchAll(/^\s*for\s+([A-Za-z_]\w*)\s+in\b/gm)) {
      addName(match[1], 'Loop variable');
    }
  } else if (['bash', 'sh', 'shell'].includes(codeBlock.language)) {
    for (const match of blockText.matchAll(/(?:^|\n)\s*(?:export\s+)?([A-Za-z_]\w*)=/g)) {
      addName(match[1], 'Shell variable');
    }
  }

  return [...names].map((entry) => {
    const [label, detail] = entry.split('\0');
    return { label, detail, type: 'variable' };
  });
}

const codeSnippets: Record<string, Completion[]> = {
  javascript: [
    snippetCompletion('function ${name}(${params}) {\n\t${}\n}', { label: 'function', detail: 'Function declaration', type: 'keyword' }),
    snippetCompletion('const ${name} = ${value};', { label: 'const', detail: 'Constant', type: 'keyword' }),
    snippetCompletion('for (const ${item} of ${items}) {\n\t${}\n}', { label: 'for-of', detail: 'For...of loop', type: 'keyword' }),
    snippetCompletion('if (${condition}) {\n\t${}\n}', { label: 'if', detail: 'If statement', type: 'keyword' }),
    snippetCompletion('try {\n\t${}\n} catch (${error}) {\n\t${}\n}', { label: 'try-catch', detail: 'Try/catch block', type: 'keyword' }),
    snippetCompletion('console.log(${value});', { label: 'console.log', detail: 'Log to console', type: 'function' }),
  ],
  typescript: [],
  python: [
    snippetCompletion('def ${name}(${params}):\n\t${}', { label: 'def', detail: 'Function definition', type: 'keyword' }),
    snippetCompletion('class ${Name}:\n\t${}', { label: 'class', detail: 'Class definition', type: 'keyword' }),
    snippetCompletion('for ${item} in ${items}:\n\t${}', { label: 'for', detail: 'For loop', type: 'keyword' }),
    snippetCompletion('if ${condition}:\n\t${}', { label: 'if', detail: 'If statement', type: 'keyword' }),
    snippetCompletion('try:\n\t${}\nexcept ${Exception}:\n\t${}', { label: 'try-except', detail: 'Try/except block', type: 'keyword' }),
    snippetCompletion('print(${value})', { label: 'print', detail: 'Print value', type: 'function' }),
  ],
  html: [
    snippetCompletion('<div>${content}</div>', { label: 'div', detail: 'Div element', type: 'text' }),
    snippetCompletion('<section>${content}</section>', { label: 'section', detail: 'Section element', type: 'text' }),
    snippetCompletion('<a href="${url}">${text}</a>', { label: 'a', detail: 'Link', type: 'text' }),
    snippetCompletion('<img src="${src}" alt="${alt}" />', { label: 'img', detail: 'Image', type: 'text' }),
    snippetCompletion('<ul>\n\t<li>${item}</li>\n</ul>', { label: 'ul', detail: 'Unordered list', type: 'text' }),
  ],
  css: [
    snippetCompletion('${selector} {\n\t${property}: ${value};\n}', { label: 'rule', detail: 'CSS rule', type: 'property' }),
    snippetCompletion('display: ${display};', { label: 'display', detail: 'Display property', type: 'property' }),
    snippetCompletion('flex-direction: ${direction};', { label: 'flex-direction', detail: 'Flex direction', type: 'property' }),
    snippetCompletion('grid-template-columns: ${columns};', { label: 'grid-template-columns', detail: 'Grid columns', type: 'property' }),
  ],
  bash: [
    snippetCompletion('for ${item} in ${items}; do\n\t${}\ndone', { label: 'for', detail: 'For loop', type: 'keyword' }),
    snippetCompletion('if [ ${condition} ]; then\n\t${}\nfi', { label: 'if', detail: 'If statement', type: 'keyword' }),
    snippetCompletion('while ${condition}; do\n\t${}\ndone', { label: 'while', detail: 'While loop', type: 'keyword' }),
  ],
  json: [
    snippetCompletion('{\n\t"${key}": ${value}\n}', { label: 'object', detail: 'JSON object', type: 'text' }),
    snippetCompletion('[\n\t${value}\n]', { label: 'array', detail: 'JSON array', type: 'text' }),
  ],
  sql: [
    snippetCompletion('SELECT ${columns}\nFROM ${table};', { label: 'select', detail: 'Select query', type: 'keyword' }),
    snippetCompletion('INSERT INTO ${table} (${columns})\nVALUES (${values});', { label: 'insert', detail: 'Insert query', type: 'keyword' }),
    snippetCompletion('UPDATE ${table}\nSET ${column} = ${value}\nWHERE ${condition};', { label: 'update', detail: 'Update query', type: 'keyword' }),
  ],
};

codeSnippets['typescript'] = codeSnippets['javascript'];
codeSnippets['jsx'] = codeSnippets['javascript'];
codeSnippets['tsx'] = codeSnippets['typescript'];
codeSnippets['shell'] = codeSnippets['bash'];
codeSnippets['sh'] = codeSnippets['bash'];
codeSnippets['py'] = codeSnippets['python'];
codeSnippets['mysql'] = codeSnippets['sql'];

const alertVariants = [
  { type: 'NOTE', detail: 'Highlights useful information' },
  { type: 'TIP', detail: 'Shares an optional tip' },
  { type: 'IMPORTANT', detail: 'Highlights crucial information' },
  { type: 'WARNING', detail: 'Calls attention to a risk' },
  { type: 'CAUTION', detail: 'Warns about negative consequences' },
];

const markdownCompletions = (context: CompletionContext): CompletionResult | null => {
  // Inside [[ ... ]] a "/" is part of a folder path, not a slash command
  if (context.matchBefore(/\[\[[^[\]\n]*$/)) return null;

  const slash = context.matchBefore(/\/[\w-]*$/);
  if (slash) {
    const commands = [
      snippetCompletion('# ${heading}', { label: '/heading', detail: 'Heading', type: 'text' }),
      snippetCompletion('## ${heading}', { label: '/heading2', detail: 'Heading 2', type: 'text' }),
      snippetCompletion('### ${heading}', { label: '/heading3', detail: 'Heading 3', type: 'text' }),
      snippetCompletion('**${text}**', { label: '/bold', detail: 'Bold text', type: 'text' }),
      snippetCompletion('*${text}*', { label: '/italic', detail: 'Italic text', type: 'text' }),
      snippetCompletion('[${text}](${url})', { label: '/link', detail: 'Link', type: 'text' }),
      snippetCompletion('- ${item}', { label: '/list', detail: 'Bulleted list', type: 'text' }),
      snippetCompletion('1. ${item}', { label: '/ordered-list', detail: 'Ordered list', type: 'text' }),
      snippetCompletion('- [ ] ${item}', { label: '/task', detail: 'Task item', type: 'text' }),
      snippetCompletion('> ${quote}', { label: '/quote', detail: 'Block quote', type: 'text' }),
      snippetCompletion('> [!NOTE]\n> ${}', { label: '/alert', detail: 'Markdown alert', type: 'text' }),
      snippetCompletion('```${language}\n${code}\n```', { label: '/code', detail: 'Code block', type: 'text' }),
      snippetCompletion('---\n', { label: '/divider', detail: 'Horizontal divider', type: 'text' }),
      snippetCompletion('| ${column1} | ${column2} |\n| --- | --- |\n| ${value1} | ${value2} |',
        { label: '/table', detail: 'TabPle', type: 'text' }),
    ];
    return { from: slash.from, options: commands };
  }

  const fence = context.matchBefore(/```[A-Za-z0-9_-]*$/);
  if (fence) {
    return {
      from: fence.from + 3,
      options: languages.map((language) => ({
        label: language.alias[0] || language.name.toLowerCase(),
        detail: language.name,
        type: 'keyword',
      })),
    };
  }

  const codeBlock = activeCodeBlock(context);
  if (!codeBlock) {
    const line = context.state.doc.lineAt(context.pos);
    const textBeforeCursor = line.text.slice(0, context.pos - line.from);
    const alert = /^(\s*(?:>\s*)+)\[!([A-Za-z]*)$/i.exec(textBeforeCursor);
    if (alert) {
      const [, quotePrefix, typedVariant] = alert;
      return {
        from: context.pos - typedVariant.length,
        options: alertVariants.map(({ type, detail }) =>
          snippetCompletion(`${type}]\n${quotePrefix}\${}`, {
            label: type,
            detail,
            type: 'keyword',
          }),
        ),
      };
    }
  }

  if (codeBlock) {
    const word = context.matchBefore(/[A-Za-z_][\w-]*$/);
    if (word || context.explicit) {
      const identifiers = identifiersInCodeBlock(context, codeBlock);
      const options = [...identifiers, ...(codeSnippets[codeBlock.language] ?? [])];
      if (options.length) {
        return {
          from: word?.from ?? context.pos,
          options,
        };
      }
    }
  }

  return null;
};

export function markdownSupport(): Extension {
  return [
    markdown({ base: markdownLanguage, codeLanguages: languages }),
    syntaxHighlighting(highlightStyle),
    autocompletion({
      activateOnTyping: true,
      override: [wikiLinkCompletions, markdownCompletions],
    }),
    keymap.of([
      ...completionKeymap,
      { key: 'Tab', run: nextSnippetField, shift: prevSnippetField },
      { key: 'Escape', run: clearSnippet },
    ]),
  ];
}

/** Editor chrome: colors from the app theme, mono font from the design tokens. */
export const editorTheme: Extension = EditorView.theme({
  '&': {
    color: 'var(--foreground)',
    backgroundColor: 'var(--card)',
    borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-gutters': { display: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
  '.cm-content': { fontSize: '13px', padding: '12px 0', caretColor: 'var(--primary)' },
  '.cm-line': { padding: '0 16px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--primary)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    {
      background: 'color-mix(in oklab, var(--primary) 22%, transparent)',
    },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  // Page links: [[Page Title]]
  '.cm-wikilink': {
    color: 'var(--primary)',
    textDecoration: 'underline',
    textDecorationColor: 'color-mix(in oklab, var(--primary) 45%, transparent)',
    textUnderlineOffset: '3px',
  },
  '.cm-wikilink-missing': {
    color: 'var(--muted-foreground)',
    textDecorationStyle: 'dashed',
    textDecorationColor: 'var(--muted-foreground)',
  },
  '.cm-completionIcon-page::after': { content: "'↗'" },
  '.cm-tooltip': {
    backgroundColor: 'var(--popover)',
    color: 'var(--popover-foreground)',
    border: '1px solid color-mix(in oklab, var(--foreground) 12%, transparent)',
    borderRadius: 'var(--radius-sm)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete': {
    // A very long page title is cut off instead of stretching the list across the screen
    maxWidth: 'min(32rem, calc(100vw - 1rem))',
    '& > ul': { fontFamily: 'var(--font-mono)', fontSize: '12px' },
    '& > ul > li': {
      display: 'flex',
      alignItems: 'center',
      padding: '4px 8px',
    },
    // The folder / shortcut text sits on the right; the name never does, even when there is no folder
    '& > ul > li > .cm-completionDetail': {
      marginLeft: 'auto',
      paddingLeft: '12px',
      flexShrink: 0,
    },
    '& > ul > li > .cm-completionLabel': {
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
    '& > ul > li[aria-selected]': {
      backgroundColor: 'var(--primary)',
      color: 'var(--primary-foreground)',
    },
  },
});
