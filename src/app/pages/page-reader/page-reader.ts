import { DatePipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronLeft,
  lucideChevronRight,
  lucideEllipsis,
  lucideFolderInput,
  lucideFileText,
  lucideHistory,
  lucideLink2,
  lucidePencil,
  lucideStar,
} from '@ng-icons/lucide';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { map } from 'rxjs';
import { Avatar } from '../../components/avatar/avatar';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';
import { EditorPreview } from '../../components/markdown-editor/editor-preview/editor-preview';
import { AuthService } from '../../services/auth.service';
import { LinkService } from '../../services/link.service';
import { PageService } from '../../services/page.service';
import { WorkspaceService } from '../../services/workspace.service';
import { relativeTime } from '../../shared/time';
import { Backlink, Page, PageLinkEdge, PageRow } from '../../utils/interface';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { LayoutService } from '../../services/layout.service';
import { ContextualPanelService } from '../../services/contextual-panel.service';
import { WikiLinkResolver } from '../../utils/wikilinks';

/** The reading view of a page. Writing happens on /pages/:id/edit. */
@Component({
  selector: 'app-page-reader',
  imports: [DatePipe, NgIcon, RouterLink, EditorPreview, Avatar, HlmDropdownMenuImports, HlmAlertDialogImports, LoadingShimmer],
  templateUrl: './page-reader.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      lucideChevronLeft,
      lucideChevronRight,
      lucideEllipsis,
      lucideFileText,
      lucideHistory,
      lucideLink2,
      lucidePencil,
      lucideStar,
      lucideFolderInput
    }),
  ],
})
export class PageReader implements AfterViewInit, OnDestroy {
  private readonly layout = inject(LayoutService);
  private readonly contextualPanel = inject(ContextualPanelService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pages = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(WorkspaceService);
  private readonly links = inject(LinkService);

  /** Follows the URL, so moving from one page to another reloads the content. */
  protected readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });

  protected readonly page = signal<Page | null>(null);
  private readonly rows = signal<PageRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly favorite = signal(false);
  protected readonly notice = signal<string | null>(null);

  readonly readerPanel = viewChild<TemplateRef<any>>('readerPanel');
  private readonly edges = signal<PageLinkEdge[]>([]);
  /** Pages that link here. */
  protected readonly backlinks = signal<Backlink[]>([]);

  /** Knows which page each [[link]] means. Links already recorded keep working after a rename. */
  protected readonly resolver = computed(
    () => new WikiLinkResolver(this.rows(), this.links.pinned(this.edges())),
  );

  protected readonly isOwner = computed(() => this.page()?.author_id === this.auth.user()?.id);
  protected readonly canEdit = computed(
    () => this.workspace.canWrite() && (this.isOwner() || (this.page()?.allow_edit ?? false)),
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

  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [page, rows, edges, backlinks] = await Promise.all([
        this.pages.get(id),
        this.pages.list(),
        this.links.outgoing(id),
        this.links.backlinks(id),
      ]);
      this.rows.set(rows);
      this.edges.set(edges);
      this.backlinks.set(backlinks);
      this.page.set(page);
      if (page) void this.trackOpen(page.id);
    } catch (e) {
      this.page.set(null);
      this.error.set(e instanceof Error ? e.message : 'Could not load the page.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Remembers that you opened the page and whether you starred it. Never blocks reading. */
  private async trackOpen(id: string): Promise<void> {
    try {
      await this.pages.recordView(id);
      this.favorite.set(await this.pages.isFavorite(id));
    } catch {
      /* recents and favorites are extras */
    }
  }

  protected ago(iso: string): string {
    return relativeTime(iso);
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
      this.say(e instanceof Error ? e.message : 'Could not update favorites.');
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
    if (!p) return;
    try {
      await this.pages.setVisibility(p.id, 'shared');
      this.page.set({ ...p, visibility: 'shared' });
    } catch (e) {
      this.say(e instanceof Error ? e.message : 'Could not share the note.');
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
      this.say(e instanceof Error ? e.message : 'Could not change the edit setting.');
    }
  }

  protected async remove(): Promise<void> {
    const p = this.page();
    if (!p || !confirm(`Delete "${p.title}"? Its history is deleted too.`)) return;
    try {
      await this.pages.remove(p.id);
      await this.router.navigateByUrl('/pages');
    } catch (e) {
      this.say(e instanceof Error ? e.message : 'Could not delete the page.');
    }
  }

  /** Press "e" to start editing (when you are allowed to, and not typing somewhere). */
  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key.toLowerCase() !== 'e' || event.ctrlKey || event.metaKey || event.altKey) return;
    const el = event.target as HTMLElement | null;
    if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
    const p = this.page();
    if (p && this.canEdit()) {
      event.preventDefault();
      void this.router.navigate(['/pages', p.id, 'edit']);
    }
  }

  private say(message: string): void {
    this.notice.set(message);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(null), 2500);
  }

  ngAfterViewInit(): void {
    this.layout.isContextualPanelVisible.set(true);
    this.contextualPanel.setContent(this.readerPanel()!);
  }

  ngOnDestroy(): void {
    this.layout.isContextualPanelVisible.set(false);
    this.contextualPanel.clearContent();
  }
}
