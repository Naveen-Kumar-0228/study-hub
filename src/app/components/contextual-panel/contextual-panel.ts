import { Component, inject } from '@angular/core';
import { ContextualPanelService } from '../../services/contextual-panel.service';
import { NgTemplateOutlet, NgClass } from '@angular/common';
import { LayoutService } from '../../services/layout.service';

@Component({
  imports: [NgTemplateOutlet, NgClass],
  selector: 'app-contextual-panel',
  styleUrl: './contextual-panel.css',
  templateUrl: './contextual-panel.html',
  host: {
    '[class]': 'layout.contextualPanelCollapsed() ? "w-0" : "w-72"',
  }
})
export class ContextualPanel {
  protected readonly layout = inject(LayoutService);
  protected readonly panelService = inject(ContextualPanelService);
}
