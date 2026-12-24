/**
 * Page links written as [[Page Title]].
 *
 * Everything that has to agree about what a link means lives here, in plain functions:
 * the editor's autocomplete and highlighting, the rendered page, and the sync that
 * records links in the database (the future graph reads that table).
 *
 * Forms inside the brackets:
 *   [[Page Title]]               link by title
 *   [[Folder/Page Title]]        link by path (used when two pages share a title)
 *   [[id:<uuid>|Page Title]]     link by id (used when the title can't be written safely)
 *   [[Page Title|shown text]]    any of the above, with your own wording
 */

export interface LinkablePage {
  id: string;
  title: string;
  parent_id: string | null;
  kind: 'folder' | 'page';
  created_at: string;
  updated_at: string;
}

export interface WikiLinkMatch {
  /** Where "[[" starts and where "]]" ends in the text. */
  from: number;
  to: number;
  /** What is written before any "|". */
  target: string;
  /** The text after "|", if any. */
  label: string | null;
}

export interface Suggestion {
  page: LinkablePage;
  /** Folders above the page, e.g. "Architecture / Sync". Empty at the top level. */
  folderPath: string;
}

/** Case, spacing and surrounding blanks never matter when comparing names. */
export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** The same text with blanks tidied but the capitals kept (for storing and showing). */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Finding links in text
// ---------------------------------------------------------------------------

type Range = [number, number];

/** Parts of the text that are code. A "[[x]]" inside code is just text. */
function codeRanges(text: string): Range[] {
  const ranges: Range[] = [];

  // Fenced blocks: a line of ``` or ~~~ opens, a line of the same character (at least as long) closes
  let offset = 0;
  let open: { char: string; length: number; start: number } | null = null;
  for (const line of text.split('\n')) {
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const char = fence[1][0];
      if (!open) {
        open = { char, length: fence[1].length, start: offset };
      } else if (char === open.char && fence[1].length >= open.length && /^ {0,3}[`~]+\s*$/.test(line)) {
        ranges.push([open.start, offset + line.length]);
        open = null;
      }
    }
    offset += line.length + 1;
  }
  if (open) ranges.push([open.start, text.length]); // an unclosed fence runs to the end

  const inFence = (i: number): Range | undefined => ranges.find(([a, b]) => i >= a && i < b);

  // Inline code: `...` or ``...`` (the closing run has the same length), never across a blank line
  let i = 0;
  while (i < text.length) {
    const fenced = inFence(i);
    if (fenced) {
      i = fenced[1];
      continue;
    }
    if (text[i] === '`' && text[i - 1] !== '\\') {
      let n = 0;
      while (text[i + n] === '`') n++;
      const stop = text.slice(i + n).search(/\n[ \t]*\n/);
      const limit = stop === -1 ? text.length : i + n + stop;
      let j = i + n;
      let end = -1;
      while (j < limit) {
        if (text[j] === '`') {
          let m = 0;
          while (text[j + m] === '`') m++;
          if (m === n) {
            end = j + m;
            break;
          }
          j += m;
        } else {
          j++;
        }
      }
      if (end !== -1) {
        ranges.push([i, end]);
        i = end;
        continue;
      }
      i += n;
      continue;
    }
    i++;
  }
  return ranges;
}

export function parseWikiLinks(text: string): WikiLinkMatch[] {
  const code = codeRanges(text);
  const matches: WikiLinkMatch[] = [];
  const pattern = /\[\[([^[\]\n]+?)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text))) {
    const from = m.index;
    if (text[from - 1] === '\\') continue; // \[[ is written on purpose
    if (code.some(([a, b]) => from >= a && from < b)) continue;

    const inner = m[1];
    const bar = inner.indexOf('|');
    const target = tidy(bar === -1 ? inner : inner.slice(0, bar));
    const label = bar === -1 ? null : tidy(inner.slice(bar + 1)) || null;
    if (!target) continue;
    matches.push({ from, to: from + m[0].length, target, label });
  }
  return matches;
}

/** The distinct things a page links to, in the order they first appear. */
export function extractTargets(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { target } of parseWikiLinks(text)) {
    const key = normalize(target);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(target);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Working out which page a link means
// ---------------------------------------------------------------------------

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) if (ch === needle[i] && ++i === needle.length) return true;
  return needle.length === 0;
}

export class WikiLinkResolver {
  private readonly byId = new Map<string, LinkablePage>();
  private readonly byTitle = new Map<string, LinkablePage[]>();
  private readonly byPath = new Map<string, LinkablePage[]>();
  private readonly paths = new Map<string, string[]>();
  private readonly pages: LinkablePage[];

  /**
   * @param rows    every folder and page you can see
   * @param pinned  link text (normalized) to page id, for links already recorded in the database.
   *                A recorded link keeps working after its page is renamed.
   */
  constructor(
    rows: readonly LinkablePage[],
    private readonly pinned: ReadonlyMap<string, string> = new Map(),
  ) {
    for (const r of rows) this.byId.set(r.id, r);
    this.pages = rows
      .filter((r) => r.kind === 'page')
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    for (const p of this.pages) {
      this.add(this.byTitle, normalize(p.title), p);
      this.add(this.byPath, normalize(this.fullPath(p)), p);
    }
  }

  private add(map: Map<string, LinkablePage[]>, key: string, page: LinkablePage): void {
    const list = map.get(key);
    if (list) list.push(page);
    else map.set(key, [page]);
  }

  /** Names of the folders above a page, outermost first. */
  private folderNames(page: LinkablePage): string[] {
    const cached = this.paths.get(page.id);
    if (cached) return cached;

    const names: string[] = [];
    const seen = new Set<string>([page.id]);
    let parent = page.parent_id ? this.byId.get(page.parent_id) : undefined;
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      names.unshift(tidy(parent.title));
      parent = parent.parent_id ? this.byId.get(parent.parent_id) : undefined;
    }
    this.paths.set(page.id, names);
    return names;
  }

  fullPath(page: LinkablePage): string {
    return [...this.folderNames(page), tidy(page.title)].join('/');
  }

  folderPath(page: LinkablePage): string {
    return this.folderNames(page).join(' / ');
  }

  pageById(id: string): LinkablePage | null {
    const p = this.byId.get(id);
    return p && p.kind === 'page' ? p : null;
  }

  /** The page a link means, or null if there is no such page. */
  resolve(target: string): LinkablePage | null {
    const t = tidy(target);
    if (!t) return null;

    if (/^id:/i.test(t)) return this.pageById(t.slice(3).trim());

    const key = normalize(t);
    const recorded = this.pinned.get(key);
    if (recorded) {
      const page = this.pageById(recorded);
      if (page) return page;
    }

    // Same title twice: the older page wins, so the answer never changes by accident
    return this.byTitle.get(key)?.[0] ?? this.byPath.get(key)?.[0] ?? null;
  }

  /** What to write between [[ and ]] so the link finds exactly this page. */
  linkTextFor(page: LinkablePage): { target: string; label: string | null } {
    const title = tidy(page.title);
    const unsafe = /[[\]|]/.test(page.title) || /^id:/i.test(title) || title === '';
    const byId = { target: `id:${page.id}`, label: tidy(title.replace(/[[\]|]/g, ' ')) || 'Untitled' };
    if (unsafe) return byId;

    if ((this.byTitle.get(normalize(title)) ?? []).length === 1) return { target: title, label: null };

    const path = this.fullPath(page);
    if (page.parent_id && (this.byPath.get(normalize(path)) ?? []).length === 1) {
      return { target: path, label: null };
    }
    return byId;
  }

  /** What a link shows when it has no wording of its own. */
  displayName(target: string, page: LinkablePage | null): string {
    if (page) return tidy(page.title) || 'Untitled';
    return /^id:/i.test(target) ? 'Missing page' : tidy(target.split('/').at(-1) ?? target);
  }

  /** Pages matching what has been typed so far, best first. */
  suggest(query: string, options: { excludeId?: string | null; limit?: number } = {}): Suggestion[] {
    const q = normalize(query);
    const scored: { page: LinkablePage; score: number }[] = [];

    for (const page of this.pages) {
      if (page.id === options.excludeId) continue;
      const title = normalize(page.title);
      let score: number;
      if (!q) score = 1;
      else if (title === q) score = 1000;
      else if (title.startsWith(q)) score = 900;
      else if (title.split(/[\s\-_/]+/).some((w) => w.startsWith(q))) score = 700;
      else if (title.includes(q)) score = 500;
      else if (normalize(this.fullPath(page)).includes(q)) score = 300;
      else if (isSubsequence(q.replace(/\s/g, ''), title.replace(/\s/g, ''))) score = 100;
      else continue;
      scored.push({ page, score });
    }

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        b.page.updated_at.localeCompare(a.page.updated_at) ||
        a.page.title.localeCompare(b.page.title),
    );
    return scored.slice(0, options.limit ?? 30).map(({ page }) => ({ page, folderPath: this.folderPath(page) }));
  }
}

// ---------------------------------------------------------------------------
// Showing links
// ---------------------------------------------------------------------------

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replaces each [[link]] with a small piece of HTML, ready for the markdown renderer:
 * a real link to the page, or a muted "missing" marker. Code is left alone.
 */
export function renderWikiLinks(text: string, resolver: WikiLinkResolver): string {
  let out = text;
  for (const link of parseWikiLinks(text).reverse()) {
    const page = resolver.resolve(link.target);
    const shown = escapeHtml(link.label ?? resolver.displayName(link.target, page));
    const html = page
      ? `<a class="wikilink" href="/pages/${encodeURIComponent(page.id)}" data-wikilink="${escapeHtml(page.id)}">${shown}</a>`
      : `<span class="wikilink wikilink-missing" title="${escapeHtml(
          /^id:/i.test(link.target) ? 'This page no longer exists' : `No page called “${link.target}” yet`,
        )}">${shown}</span>`;
    out = out.slice(0, link.from) + html + out.slice(link.to);
  }
  return out;
}
