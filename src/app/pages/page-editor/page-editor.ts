import { DatePipe, NgClass } from '@angular/common';
import { Component, ChangeDetectionStrategy, OnInit, inject, signal, computed, HostListener } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBookOpen,
  lucideChevronRight,
  lucideCode,
  lucideColumns2,
  lucideEllipsis,
  lucideHistory,
  lucidePencil,
  lucideSave,
  lucideStar,
} from '@ng-icons/lucide';
import { MarkdownEditor } from '../../components/markdown-editor/markdown-editor';
import { HasUnsavedChanges } from '../../guards/unsaved.guard';
import { AuthService } from '../../services/auth.service';
import { ConflictError, PageService } from '../../services/page.service';
import { EditorMode, ModeOption, Page, PageRow } from '../../utils/interface';
import { relativeTime } from '../../shared/time';
import { HlmResizableImports } from '@spartan-ng/helm/resizable';
import { EditorToolbar } from '../../components/markdown-editor/editor-toolbar/editor-toolbar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { WorkspaceService } from '../../services/workspace.service';


@Component({
  imports: [DatePipe, NgClass, NgIcon, RouterLink, MarkdownEditor, HlmResizableImports, HlmDropdownMenuImports],
  selector: 'app-page-editor',
  styleUrl: './page-editor.css',
  templateUrl: './page-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      lucideBookOpen,
      lucideChevronRight,
      lucideCode,
      lucideColumns2,
      lucideHistory,
      lucidePencil,
      lucideSave,
      lucideEllipsis,
      lucideStar
    }),
  ],
})
export class PageEditor implements OnInit, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pages = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(WorkspaceService);

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private leaving = false;

  protected readonly modes: ModeOption[] = [
    { value: 'source', label: 'Source', icon: 'lucideCode' },
    { value: 'split', label: 'Split', icon: 'lucideColumns2' },
    { value: 'read', label: 'Read', icon: 'lucideBookOpen' },
  ];

  protected readonly modeIdle =
    'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
  protected readonly modeActive =
    'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface';

  protected readonly page = signal<Page | null>(null);
  private readonly rows = signal<PageRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly mode = signal<EditorMode>('split');
  protected readonly favorite = signal(false);

  // The draft being typed
  protected readonly title = signal('');
  protected readonly body = signal('');

  protected readonly isOwner = computed(() => this.page()?.author_id === this.auth.user()?.id);
  protected readonly canEdit = computed(() => this.isOwner() || (this.page()?.allow_edit ?? false));
  protected readonly effectiveMode = computed<EditorMode>(() =>
    this.canEdit() ? this.mode() : 'read',
  );
  protected readonly readOnlyMessage = computed(() =>
    this.workspace.canWrite()
      ? `Read only. ${this.page()?.authorName} hasn't allowed edits on this page.`
      : 'Read only. The workspace owner has turned off editing for members.',
  );
  protected readonly dirty = computed(() => {
    const p = this.page();
    return !!p && (this.title() !== p.title || this.body() !== p.body);
  });

  protected readonly permissionLabel = computed(() =>
    !this.canEdit() ? 'Read only' : this.page()?.visibility === 'private' ? 'Private' : this.isOwner() ? 'Owner' : 'Shared · Can edit',
  );

  protected readonly statusLabel = computed(() =>
    this.saving() ? 'Saving...' : this.dirty() ? 'Unsaved changes' : 'Saved',
  );
  protected readonly statusClass = computed(() =>
    this.dirty() || this.saving()
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-success-container text-on-success-container',
  );
  protected readonly dotClass = computed(() =>
    this.dirty() || this.saving() ? 'bg-warning' : 'bg-success',
  );

  protected readonly editedAgo = computed(() => {
    const p = this.page();
    return p ? relativeTime(p.updated_at) : '';
  });

  /** Folders above this page, outermost first. */
  protected readonly crumbs = computed(() => {
    const byId = new Map(this.rows().map((r) => [r.id, r]));
    const trail: PageRow[] = [];
    let parent = this.page()?.parent_id ?? null;
    while (parent && byId.has(parent)) {
      const folder = byId.get(parent)!;
      trail.unshift(folder);
      parent = folder.parent_id;
    }
    return trail;
  });

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  hasUnsavedChanges(): boolean {
    return !this.leaving && this.dirty();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(e: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) e.preventDefault();
  }

  @HostListener('window:keydown', ['$event'])
  protected onKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void this.save();
    }
  }

  protected async reload(): Promise<void> {
    this.error.set(null);
    this.conflict.set(false);
    try {
      const [page, rows] = await Promise.all([this.pages.get(this.id), this.pages.list()]);
      this.rows.set(rows);
      this.page.set(page);
      this.title.set(page?.title ?? '');
      this.body.set(page?.body ?? '');
      if (page) void this.trackOpen(page.id);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the page.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    const p = this.page();
    if (!p || !this.canEdit() || !this.dirty() || this.saving()) return;

    const title = this.title().trim() || 'Untitled';
    const body = this.body();

    this.saving.set(true);
    this.error.set(null);
    this.conflict.set(false);
    try {
      const updatedAt = await this.pages.save(p.id, title, body, p.updated_at);
      this.page.set({
        ...p,
        title,
        body,
        updated_at: updatedAt,
        editorName: this.auth.profile()?.username ?? p.editorName,
      });
      this.title.set(title);
    } catch (e) {
      this.conflict.set(e instanceof ConflictError);
      this.error.set(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      this.saving.set(false);
    }
  }

   private async trackOpen(id: string): Promise<void> {
    try {
      await this.pages.recordView(id);
      this.favorite.set(await this.pages.isFavorite(id));
    } catch {
      /* recents and favorites are extras */
    }
  }

  protected async toggleFavorite(): Promise<void> {
    const p = this.page();
    if (!p) return;
    const next = !this.favorite();
    this.favorite.set(next); // instant; undone below if it fails
    try {
      await this.pages.setFavorite(p.id, next);
    } catch (e) {
      this.favorite.set(!next);
      this.error.set(e instanceof Error ? e.message : 'Could not update favorites.');
    }
  }

   protected async moveToShared(): Promise<void> {
    const p = this.page();
    if (!p || !confirm('Share this note with everyone in the workspace? It will appear in All Pages.')) return;
    try {
      await this.pages.setVisibility(p.id, 'shared');
      this.page.set({ ...p, visibility: 'shared' });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not share the note.');
    }
  }

  protected async toggleAllowEdit(allow: boolean): Promise<void> {
    const p = this.page();
    if (!p) return;
    try {
      await this.pages.setAllowEdit(p.id, allow);
      this.page.set({ ...p, allow_edit: allow });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not change the edit setting.');
    }
  }

  protected async remove(): Promise<void> {
    const p = this.page();
    if (!p || !confirm(`Delete "${p.title}"? Its history is deleted too.`)) return;
    try {
      await this.pages.remove(p.id);
      this.leaving = true;
      await this.router.navigateByUrl('/pages');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not delete the page.');
    }
  }
}
