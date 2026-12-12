import { Edit, FormatAction } from './interface';

export function normalizeUrl(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^(https?:\/\/|mailto:)\S+$/i.test(value)) return value;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value)) return `https://${value}`; // "example.com/x"
  return null;
}

export function applyFormat(action: FormatAction, text: string, start: number, end: number): Edit {
  switch (action) {
    case 'bold':
      return wrap(text, start, end, '**', '**', 'bold text');
    case 'italic':
      return wrap(text, start, end, '_', '_', 'italic text');
    case 'strike':
      return wrap(text, start, end, '~~', '~~', 'strikethrough');
    case 'code':
      return wrap(text, start, end, '`', '`', 'code');
    case 'link':
      return link(text, start, end);
    case 'paragraph':
      return clearHeading(text, start, end);
    case 'h1':
    case 'h2':
    case 'h3':
    case 'ul':
    case 'ol':
    case 'task':
    case 'quote':
      return prefixLines(text, start, end, action);
    case 'codeblock':
      return codeBlock(text, start, end);
    case 'table':
      return table(text, start);
  }
}

/** Wraps the selection in markers, or removes them if already there. */
export function wrap(
  text: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
): Edit {
  const sel = text.slice(start, end);

  // Markers sit just outside the selection: remove them
  if (
    start >= before.length &&
    text.slice(start - before.length, start) === before &&
    text.slice(end, end + after.length) === after
  ) {
    const from = start - before.length;
    return { from, to: end + after.length, insert: sel, selStart: from, selEnd: from + sel.length };
  }

  // Markers are part of the selection: remove them
  if (sel.length >= before.length + after.length && sel.startsWith(before) && sel.endsWith(after)) {
    const inner = sel.slice(before.length, sel.length - after.length);
    return { from: start, to: end, insert: inner, selStart: start, selEnd: start + inner.length };
  }

  const inner = sel || placeholder;
  return {
    from: start,
    to: end,
    insert: before + inner + after,
    selStart: start + before.length,
    selEnd: start + before.length + inner.length,
  };
}

function link(text: string, start: number, end: number): Edit {
  const sel = text.slice(start, end) || 'link text';
  const insert = `[${sel}](url)`;
  const urlStart = start + sel.length + 3; // after "[sel]("
  return { from: start, to: end, insert, selStart: urlStart, selEnd: urlStart + 3 };
}

const ANY_PREFIX = /^(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+\.\s+|>\s?)/;

const HAS_PREFIX: Record<string, RegExp> = {
  h1: /^#\s+/,
  h2: /^##\s+/,
  h3: /^###\s+/,
  ul: /^[-*+]\s+(?!\[[ xX]\])/,
  ol: /^\d+\.\s+/,
  task: /^[-*+]\s+\[[ xX]\]\s+/,
  quote: /^>\s?/,
};

function makePrefix(kind: string, index: number): string {
  switch (kind) {
    case 'h1':
      return '# ';
    case 'h2':
      return '## ';
    case 'h3':
      return '### ';
    case 'ul':
      return '- ';
    case 'ol':
      return `${index + 1}. `;
    case 'task':
      return '- [ ] ';
    default:
      return '> ';
  }
}

/** Applies (or toggles off) a line prefix such as a heading or list marker on every selected line. */
export function prefixLines(text: string, start: number, end: number, kind: string): Edit {
  // A selection that ends at the very start of a line shouldn't include that line
  const effectiveEnd = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = text.indexOf('\n', effectiveEnd);
  if (lineEnd === -1) lineEnd = text.length;

  const lines = text.slice(lineStart, lineEnd).split('\n');
  const matcher = HAS_PREFIX[kind];

  const targets = lines.filter((l) => l.trim() !== '' || lines.length === 1);
  const allHave = targets.length > 0 && targets.every((l) => matcher.test(l.trimStart()));

  let n = 0;
  const out = lines.map((line) => {
    if (line.trim() === '' && lines.length > 1) return line;
    const indent = line.match(/^\s*/)?.[0] ?? '';
    const body = line.slice(indent.length).replace(ANY_PREFIX, '');
    if (allHave) return indent + body;
    return indent + makePrefix(kind, n++) + body;
  });

  const insert = out.join('\n');
  const collapsed = start === end;
  return {
    from: lineStart,
    to: lineEnd,
    insert,
    selStart: collapsed ? lineStart + insert.length : lineStart,
    selEnd: lineStart + insert.length,
  };
}

function codeBlock(text: string, start: number, end: number): Edit {
  const sel = text.slice(start, end);
  const lead = start > 0 && text[start - 1] !== '\n' ? '\n' : '';
  const insert = `${lead}\`\`\`\n${sel}\n\`\`\``;
  const innerStart = start + lead.length + 4; // after "```\n"
  return { from: start, to: end, insert, selStart: innerStart, selEnd: innerStart + sel.length };
}

function table(text: string, start: number): Edit {
  const lead = start > 0 && text[start - 1] !== '\n' ? '\n\n' : '';
  const header = '| Column 1 | Column 2 | Column 3 |';
  const insert = `${lead}${header}\n| --- | --- | --- |\n|  |  |  |\n`;
  const selStart = start + lead.length + 2;
  return { from: start, to: start, insert, selStart, selEnd: selStart + 8 }; // selects "Column 1"
}

/**
 * Enter at the end of a list/quote line: continue the list, or end it if the item is empty.
 * Returns null when normal Enter behaviour should happen.
 */
export function continueList(text: string, start: number, end: number): Edit | null {
  if (start !== end) return null;
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = text.indexOf('\n', start);
  if (lineEnd === -1) lineEnd = text.length;
  if (start !== lineEnd) return null; // only when the cursor is at the end of the line

  const line = text.slice(lineStart, lineEnd);

  const list = line.match(/^(\s*)(?:([-*+])|(\d+)\.)\s+(\[[ xX]\]\s+)?(.*)$/);
  if (list) {
    const [, indent, bullet, num, task, content] = list;
    if (content.trim() === '') {
      return { from: lineStart, to: lineEnd, insert: '', selStart: lineStart, selEnd: lineStart };
    }
    const marker = bullet ? `${bullet} ` : `${Number(num) + 1}. `;
    const prefix = indent + marker + (task ? '[ ] ' : '');
    const pos = start + 1 + prefix.length;
    return { from: start, to: start, insert: '\n' + prefix, selStart: pos, selEnd: pos };
  }

  const quote = line.match(/^(\s*)>\s?(.*)$/);
  if (quote) {
    if (quote[2].trim() === '') {
      return { from: lineStart, to: lineEnd, insert: '', selStart: lineStart, selEnd: lineStart };
    }
    const prefix = quote[1] + '> ';
    const pos = start + 1 + prefix.length;
    return { from: start, to: start, insert: '\n' + prefix, selStart: pos, selEnd: pos };
  }

  return null;
}

/** Turns heading lines back into normal text ("Normal text" in the heading menu). */
function clearHeading(text: string, start: number, end: number): Edit {
  const effectiveEnd = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = text.indexOf('\n', effectiveEnd);
  if (lineEnd === -1) lineEnd = text.length;

  const insert = text
    .slice(lineStart, lineEnd)
    .split('\n')
    .map((line) => line.replace(/^(\s*)#{1,6}\s+/, '$1'))
    .join('\n');

  const collapsed = start === end;
  return {
    from: lineStart,
    to: lineEnd,
    insert,
    selStart: collapsed ? lineStart + insert.length : lineStart,
    selEnd: lineStart + insert.length,
  };
}

export async function squareAvatar(file: Blob, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file); // also applies the photo's rotation
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process that image.');
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();

  const toBlob = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  const webp = await toBlob('image/webp', 0.9);
  if (webp && webp.type === 'image/webp') return webp;

  const jpeg = await toBlob('image/jpeg', 0.9);
  if (!jpeg) throw new Error('Could not process that image.');
  return jpeg;
}

/** A short plain-text preview of markdown (headings, links and formatting removed). */
export function plainSnippet(markdown: string, max = 110): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.|>)\s+/gm, '')
    .replace(/[*_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** A page title from the first line of a quick note, e.g. "# Ideas" becomes "Ideas". */
export function titleFromText(text: string, fallback = 'Quick note'): string {
  const line = text
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.|>)\s+/, '')
        .replace(/[*_`~]/g, '')
        .trim(),
    )
    .find((l) => l.length > 0);
  if (!line) return fallback;
  return line.length > 60 ? `${line.slice(0, 60).trimEnd()}…` : line;
}
