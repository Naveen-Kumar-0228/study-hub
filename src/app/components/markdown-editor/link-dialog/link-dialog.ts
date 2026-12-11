import { ChangeDetectionStrategy, Component, effect, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { normalizeUrl } from '../../../utils/helper';
import { LinkResult } from '../../../utils/interface';

@Component({
  imports: [],
  selector: 'app-link-dialog',
  styleUrl: './link-dialog.css',
  templateUrl: './link-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LinkDialog {
  readonly open = input(false);
  /** Prefilled with the selected text. */
  readonly initialText = input('');
  readonly submitted = output<LinkResult>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly text = signal('');
  protected readonly url = signal('');
  protected readonly error = signal<string | null>(null);

  // One full color set at a time, so the error border isn't overridden
  protected readonly fieldOk =
    'border-light-outline-variant dark:border-dark-outline-variant focus:border-light-primary focus:ring-light-primary dark:focus:border-dark-primary dark:focus:ring-dark-primary';
  protected readonly fieldBad =
    'border-light-error dark:border-dark-error focus:border-light-error focus:ring-light-error dark:focus:border-dark-error dark:focus:ring-dark-error';

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open()) {
        this.text.set(this.initialText());
        this.url.set('');
        this.error.set(null);
        if (!el.open) el.showModal();
        // Selected text becomes the link text, so go straight to the URL
        queueMicrotask(() =>
          el
            .querySelector<HTMLInputElement>(this.initialText() ? '#link-url' : '#link-text')
            ?.focus(),
        );
      } else if (el.open) {
        el.close();
      }
    });
  }

  protected submit(): void {
    const url = normalizeUrl(this.url());
    if (!url) {
      this.error.set('Enter a link like https://example.com');
      return;
    }
    this.submitted.emit({ text: this.text().trim() || url, url });
  }

  protected cancel(): void {
    this.dialog().nativeElement.close();
  }
}
