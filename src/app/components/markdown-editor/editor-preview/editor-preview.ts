import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import DOMPurify, { type UponSanitizeAttributeHook } from 'dompurify';
import { Marked } from 'marked';
import markedAlert from 'marked-alert';
import markedShiki from 'marked-shiki';
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import bash from '@shikijs/langs/bash';
import css from '@shikijs/langs/css';
import html from '@shikijs/langs/html';
import javascript from '@shikijs/langs/javascript';
import json from '@shikijs/langs/json';
import markdown from '@shikijs/langs/markdown';
import python from '@shikijs/langs/python';
import sql from '@shikijs/langs/sql';
import typescript from '@shikijs/langs/typescript';
import githubDark from '@shikijs/themes/github-dark-high-contrast';
import githubLight from '@shikijs/themes/github-light-high-contrast';
import { WikiLinkResolver, renderWikiLinks } from '../../../utils/wikilinks';

function sanitizeMarkdownHtml(html: string): string {
  const shikiStyleHook: UponSanitizeAttributeHook = (node, data) => {
    if (data.attrName !== 'style') return;

    if (node.tagName !== 'SPAN' || !node.closest('pre.shiki')) {
      data.keepAttr = false;
      return;
    }

    const colorVariables = data.attrValue
      .split(';')
      .map((declaration) => declaration.split(':').map((part) => part.trim()))
      .filter(
        ([property, value]) =>
          /^--shiki-(light|dark)$/i.test(property ?? '') && /^#[\da-f]{3,8}$/i.test(value ?? ''),
      )
      .map(([property, value]) => `${property}:${value}`);

    data.attrValue = colorVariables.join(';');
    data.keepAttr = colorVariables.length > 0;
  };

  DOMPurify.addHook('uponSanitizeAttribute', shikiStyleHook);
  try {
    return DOMPurify.sanitize(html);
  } finally {
    DOMPurify.removeHook('uponSanitizeAttribute', shikiStyleHook);
  }
}

const highlighter = createHighlighterCore({
  themes: [githubLight, githubDark],
  langs: [bash, css, html, javascript, json, markdown, python, sql, typescript],
  langAlias: {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    md: 'markdown',
    mysql: 'sql',
  },
  engine: createJavaScriptRegexEngine(),
});

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
}

const marked = new Marked(
  { gfm: true, breaks: false },
  markedAlert(),
  markedShiki({
    async highlight(code, language) {
      const loadedHighlighter = await highlighter;
      const supportedLanguage = [
        'bash',
        'css',
        'html',
        'javascript',
        'json',
        'markdown',
        'python',
        'py',
        'sh',
        'shell',
        'sql',
        'text',
        'typescript',
        'ts',
        'tsx',
        'js',
        'jsx',
        'md',
        'mysql',
      ].includes(language.toLowerCase())
        ? language.toLowerCase()
        : 'text';

      const highlighted = loadedHighlighter.codeToHtml(code, {
        lang: supportedLanguage,
        themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' },
        defaultColor: false,
        structure: 'classic',
      });

      // Show what the author typed (e.g. "ts"), falling back to "text".
      const label = escapeHtml(language.trim() || 'text');

      return (
        `<div class="code-block">` +
        `<div class="code-header">` +
        `<span class="code-lang">${label}</span>` +
        `<button type="button" class="code-copy" aria-label="Copy code">Copy</button>` +
        `</div>` +
        highlighted +
        `</div>`
      );
    },
  }),
);
marked.use({
  renderer: {
    checkbox({ checked }) {
      return `<span aria-hidden="true" class="task-box">${checked ? '☑' : '☐'}</span> `;
    },
  },
});

@Component({
  imports: [],
  selector: 'app-editor-preview',
  styleUrl: './editor-preview.css',
  templateUrl: './editor-preview.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class EditorPreview {
  readonly source = input('');
  /** 'boxed' is the framed preview used beside the editor; 'plain' is page content for reading. */
  readonly variant = input<'boxed' | 'plain'>('boxed');
  /** Turns [[page links]] into links. Without it they are shown as typed. */
  readonly resolver = input<WikiLinkResolver | null>(null);

  protected readonly boxedClass =
    'min-h-[60vh] rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg sm:p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container';

  protected readonly html = signal<SafeHtml | string>('');
  protected readonly rendering = signal(false);
  protected readonly renderError = signal('');

  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);

  constructor() {
    effect((onCleanup) => {
      const resolver = this.resolver();
      const markdown = this.source();
      const source = resolver ? renderWikiLinks(markdown, resolver) : markdown;
      let active = true;
      onCleanup(() => {
        active = false;
      });

      this.renderError.set('');
      this.rendering.set(true);
      void marked
        .parse(source, { async: true })
        .then((html) => {
          if (active) {
            const sanitizedHtml = sanitizeMarkdownHtml(html);
            this.html.set(this.sanitizer.bypassSecurityTrustHtml(sanitizedHtml));
            this.rendering.set(false);
          }
        })
        .catch((error: unknown) => {
          if (!active) return;
          this.html.set('');
          this.rendering.set(false);
          this.renderError.set(
            error instanceof Error ? error.message : 'Markdown preview could not be rendered.',
          );
        });
    });
  }

  protected onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    const copyButton = target.closest<HTMLButtonElement>('button.code-copy');
    if (copyButton) {
      void this.copyCode(copyButton);
      return;
    }

    const link = target.closest('a');

    // A [[page link]]: move to that page inside the app (ctrl/cmd/middle click still opens a new tab)
    const pageId = link?.getAttribute('data-wikilink');
    if (pageId) {
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        void this.router.navigate(['/pages', pageId]);
      }
      return;
    }

    const href = link?.getAttribute('href') ?? '';
    if (link && /^(https?:|mailto:)/i.test(href)) {
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  }

  private async copyCode(button: HTMLButtonElement): Promise<void> {
    const code = button.closest('.code-block')?.querySelector('pre')?.textContent ?? '';
    let label = 'Copied';
    try {
      await navigator.clipboard.writeText(code.replace(/\n$/, ''));
    } catch {
      label = 'Failed';
    }
    button.textContent = label;
    button.dataset['state'] = label.toLowerCase();
    setTimeout(() => {
      if (!button.isConnected) return;
      button.textContent = 'Copy';
      delete button.dataset['state'];
    }, 1500);
  }
}
