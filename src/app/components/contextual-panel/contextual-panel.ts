import { A11yModule } from '@angular/cdk/a11y';
import { Component, HostListener, inject } from '@angular/core';
import { ContextualPanelService } from '../../services/contextual-panel.service';
import { NgTemplateOutlet } from '@angular/common';
import { LayoutService } from '../../services/layout.service';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';

@Component({
  imports: [NgTemplateOutlet, NgIcon, A11yModule],
  selector: 'app-contextual-panel',
  styleUrl: './contextual-panel.css',
  templateUrl: './contextual-panel.html',
  providers: [provideIcons({ lucideX })],
  host: {
    '[class]': 'layout.contextualPanelCollapsed() ? "w-0 shrink-0" : "w-0 shrink-0 xl:w-72"',
  }
})
export class ContextualPanel {
  protected readonly layout = inject(LayoutService);
  protected readonly panelService = inject(ContextualPanelService);

  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    if (!event.defaultPrevented && this.layout.contextualPanelMobileOpen()) {
      this.layout.closeContextualPanelMobile();
    }
  }
}
