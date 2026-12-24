import { Service, signal, TemplateRef } from '@angular/core';

@Service()
export class ContextualPanelService {
  content = signal<TemplateRef<any> | null>(null);

  setContent(template: TemplateRef<any>) {
    this.content.set(template);
  }

  clearContent() {
    this.content.set(null);
  }
}
