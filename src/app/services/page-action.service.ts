import { computed, inject, Service, signal } from '@angular/core';
import { PageService } from './page.service';
import { Router } from '@angular/router';
import { WorkspaceService } from './workspace.service';

@Service()
export class PageActionService {
  private readonly pages = inject(PageService);
  private readonly router = inject(Router);
  private readonly workspace = inject(WorkspaceService);

  readonly currentFolderId = signal<string | null>(null);
  readonly busy = signal(false);

  readonly disabled = computed(() => this.busy() || !this.workspace.canWrite());

  async newPage(parentId: string | null = this.currentFolderId()): Promise<void> {
    if (this.disabled()) return;
    this.busy.set(true);
    try {
      const id = await this.pages.create('page', parentId, 'Untitled');
      await this.router.navigate(['/pages', id, 'edit']);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not create the page.');
    } finally {
      this.busy.set(false);
    }
  }
}
