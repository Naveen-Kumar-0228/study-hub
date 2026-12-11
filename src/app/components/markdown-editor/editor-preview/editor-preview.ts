import { ChangeDetectionStrategy, Component, computed, input, ViewEncapsulation } from '@angular/core';
import { Marked } from 'marked';

const marked = new Marked({ gfm: true, breaks: false });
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

  protected readonly html = computed(() => marked.parse(this.source(), { async: false }) as string);

  /** Open external links in a new tab so you never lose an unsaved page. */
  protected onClick(event: MouseEvent): void {
    const link = (event.target as HTMLElement).closest('a');
    const href = link?.getAttribute('href') ?? '';
    if (link && /^(https?:|mailto:)/i.test(href)) {
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  }
}
