import { DatePipe, NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideChevronRight,
  lucideCode,
  lucideColumns2,
  lucideEllipsis,
  lucideFolder,
  lucideHistory,
  lucideLink2,
  lucideSave,
  lucideStar,
} from '@ng-icons/lucide';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { MarkdownEditor } from '../../components/markdown-editor/markdown-editor';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';
import { HasUnsavedChanges } from '../../guards/unsaved.guard';
import { AuthService } from '../../services/auth.service';
import { LinkService } from '../../services/link.service';
import { ConflictError, PageService } from '../../services/page.service';
import { WorkspaceService } from '../../services/workspace.service';
import { relativeTime } from '../../shared/time';
import { EditorMode, ModeOption, Page, PageLinkEdge, PageRow } from '../../utils/interface';
import { WikiLinkResolver } from '../../utils/wikilinks';

interface FolderOption {
  id: string | null;
  label: string;
}

/** The writing view of a page. Reading happens on /pages/:id. */
@Component({
  imports: [DatePipe, NgClass, NgIcon, RouterLink, MarkdownEditor, HlmDropdownMenuImports, LoadingShimmer],
  selector: 'app-page-editor',
  styleUrl: './page-editor.css',
  templateUrl: './page-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      lucideCheck,
      lucideChevronRight,
      lucideCode,
      lucideColumns2,
      lucideEllipsis,
      lucideFolder,
      lucideHistory,
      lucideLink2,
      lucideSave,
      lucideStar,
    }),
  ],
})
export class PageEditor implements OnInit, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pages = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(WorkspaceService);
  private readonly links = inject(LinkService);

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private leaving = false;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  // Reading is its own page now, so the editor only has two layouts
  protected readonly modes: ModeOption[] = [
    { value: 'source', label: 'Source', icon: 'lucideCode' },
    { value: 'split', label: 'Split', icon: 'lucideColumns2' },
  ];

  protected readonly modeIdle =
    'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
  protected readonly modeActive =
    'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface';

  protected readonly page = signal<Page | null>(null);
  private readonly rows = signal<PageRow[]>([]);
  private readonly edges = signal<PageLinkEdge[]>([]);

  /** Knows which pages exist: powers [[ autocomplete and the colouring of page links. */
  protected readonly resolver = computed(
    () => new WikiLinkResolver(this.rows(), this.links.pinned(this.edges())),
  );
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly favorite = signal(false);

  // Split needs room for two columns, so on phones and small tablets the editor is one column
  private readonly desktop = signal(window.matchMedia('(min-width: 1024px)').matches);
  // Your default from User Settings. An old "read" preference now means Split.
  protected readonly mode = signal<EditorMode>(
    this.auth.profile()?.default_editor_mode === 'source' ? 'source' : 'split',
  );

  // The draft being typed
  protected readonly title = signal('');
  protected readonly body = signal('');

  protected readonly isOwner = computed(() => this.page()?.author_id === this.auth.user()?.id);
  protected readonly canEdit = computed(
    () => this.workspace.canWrite() && (this.isOwner() || (this.page()?.allow_edit ?? false)),
  );
  protected readonly effectiveMode = computed<EditorMode>(() =>
    this.desktop() ? this.mode() : 'source',
  );
  protected readonly dirty = computed(() => {
    const p = this.page();
    return !!p && (this.title() !== p.title || this.body() !== p.body);
  });

  protected readonly statusLabel = computed(() =>
    this.saving() ? 'Saving…' : this.dirty() ? 'Unsaved' : 'Saved',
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

  /** Where this page can live: the top level or any folder, indented to show nesting. */
  protected readonly folderOptions = computed<FolderOption[]>(() => {
    const children = new Map<string | null, PageRow[]>();
    for (const r of this.rows()) {
      if (r.kind !== 'folder') continue;
      const list = children.get(r.parent_id) ?? [];
      list.push(r);
      children.set(r.parent_id, list);
    }
    const out: FolderOption[] = [{ id: null, label: 'Top level' }];
    const walk = (parent: string | null, depth: number): void => {
      for (const f of (children.get(parent) ?? []).sort((a, b) => a.title.localeCompare(b.title))) {
        out.push({ id: f.id, label: `${'\u2003'.repeat(depth)}${f.title}` });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  });

  constructor() {
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent): void => this.desktop.set(e.matches);
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }

  async ngOnInit(): Promise<void> {
    await this.reload();
    // Anyone who can't edit this page belongs on the reading view
    const p = this.page();
    if (p && !this.canEdit()) {
      this.leaving = true;
      await this.router.navigate(['/pages', p.id], { replaceUrl: true });
    }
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
      const [page, rows, edges] = await Promise.all([
        this.pages.get(this.id),
        this.pages.list(),
        this.links.outgoing(this.id),
      ]);
      this.rows.set(rows);
      this.edges.set(edges);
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

  /** "Done": saves any changes, then goes to the reading view. Stays here if saving fails. */
  protected async done(): Promise<void> {
    const p = this.page();
    if (!p) return;
    if (this.dirty()) {
      await this.save();
      if (this.dirty()) return; // the error is already on screen
    }
    await this.router.navigate(['/pages', p.id]);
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

  /** Ctrl/Cmd+click on a [[link]] in the editor. */
  protected async openLinkedPage(pageId: string): Promise<void> {
    await this.router.navigate(['/pages', pageId]); // asks first if there are unsaved changes
  }

  protected async changeFolder(parentId: string | null): Promise<void> {
    const p = this.page();
    if (!p || parentId === p.parent_id) return;
    try {
      await this.pages.move(p.id, parentId);
      this.page.set({ ...p, parent_id: parentId });
      this.say('Page moved');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not move the page.');
    }
  }

  protected async copyLink(): Promise<void> {
    const p = this.page();
    if (!p) return;
    try {
      await navigator.clipboard.writeText(`${location.origin}/pages/${p.id}`);
      this.say('Link copied');
    } catch {
      this.say('Could not copy the link');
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

  protected async toggleAllowEdit(): Promise<void> {
    const p = this.page();
    if (!p) return;
    const allow = !p.allow_edit;
    try {
      await this.pages.setAllowEdit(p.id, allow);
      this.page.set({ ...p, allow_edit: allow });
      this.say(allow ? 'Others can now edit this page' : 'Only you can edit this page');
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

  private say(message: string): void {
    this.notice.set(message);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(null), 2500);
  }
}
