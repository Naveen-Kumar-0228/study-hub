import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown } from '@ng-icons/lucide';
import { FormatAction, HeadingOption } from '../../../utils/interface';

@Component({
  imports: [NgIcon],
  selector: 'app-heading-menu',
  styleUrl: './heading-menu.css',
  templateUrl: './heading-menu.html',
  providers: [provideIcons({ lucideChevronDown })],
  host: { class: 'relative inline-flex' },
})
export class HeadingMenu {
  readonly label = input('Text');
  readonly picked = output<FormatAction>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);

  protected readonly options: HeadingOption[] = [
    { action: 'paragraph', label: 'Text', hint: '' },
    { action: 'h1', label: 'Heading 1', hint: '#' },
    { action: 'h2', label: 'Heading 2', hint: '##' },
    { action: 'h3', label: 'Heading 3', hint: '###' },
  ];

  protected choose(action: FormatAction): void {
    this.open.set(false);
    this.picked.emit(action);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node))
      this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}
