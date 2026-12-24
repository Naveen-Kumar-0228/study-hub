import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBold,
  lucideBrackets,
  lucideCode,
  lucideItalic,
  lucideLink2,
  lucideList,
  lucideListChecks,
  lucideListOrdered,
  lucideQuote,
  lucideStrikethrough,
  lucideTable,
  lucideTerminal,
} from '@ng-icons/lucide';
import { HeadingMenu } from '../heading-menu/heading-menu';
import { FormatAction, ToolbarButton } from '../../../utils/interface';

@Component({
  imports: [NgIcon, HeadingMenu],
  selector: 'app-editor-toolbar',
  styleUrl: './editor-toolbar.css',
  templateUrl: './editor-toolbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      lucideBold,
      lucideBrackets,
      lucideCode,
      lucideItalic,
      lucideLink2,
      lucideList,
      lucideListChecks,
      lucideListOrdered,
      lucideQuote,
      lucideStrikethrough,
      lucideTable,
      lucideTerminal,
    }),
  ],
})
export class EditorToolbar {
  readonly headingLabel = input('Text');
  readonly format = output<FormatAction>();
  readonly linkRequested = output<void>();
  readonly pageLinkRequested = output<void>();

  protected readonly groups: ToolbarButton[][] = [
    [
      { action: 'bold', label: 'Bold (Ctrl+B)', icon: 'lucideBold' },
      { action: 'italic', label: 'Italic (Ctrl+I)', icon: 'lucideItalic' },
      { action: 'strike', label: 'Strikethrough', icon: 'lucideStrikethrough' },
      { action: 'code', label: 'Inline code', icon: 'lucideCode' },
      { action: 'link', label: 'Insert link (Ctrl+K)', icon: 'lucideLink2' },
      { action: 'pagelink', label: 'Link to a page ([[ )', icon: 'lucideBrackets' },
    ],
    [
      { action: 'ul', label: 'Bulleted list', icon: 'lucideList' },
      { action: 'ol', label: 'Numbered list', icon: 'lucideListOrdered' },
      { action: 'task', label: 'Checklist', icon: 'lucideListChecks' },
      { action: 'quote', label: 'Quote', icon: 'lucideQuote' },
    ],
    [
      { action: 'codeblock', label: 'Code block', icon: 'lucideTerminal' },
      { action: 'table', label: 'Insert table', icon: 'lucideTable' },
    ],
  ];

  protected press(button: ToolbarButton): void {
    if (button.action === 'link') this.linkRequested.emit();
    else if (button.action === 'pagelink') this.pageLinkRequested.emit();
    else this.format.emit(button.action);
  }
}
