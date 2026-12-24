import { DatePipe, NgClass, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  model,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideChevronDown,
  lucideChevronRight,
  lucideEllipsis,
  lucideFileText,
  lucideFolder,
  lucideFolderPlus,
  lucideLayoutGrid,
  lucideList,
  lucidePlus,
  lucideSave,
  lucideSearch,
  lucideTrash2,
} from '@ng-icons/lucide';
import { AuthService } from '../../services/auth.service';
import { PageActionService } from '../../services/page-action.service';
import { PageService } from '../../services/page.service';
import { relativeTime } from '../../shared/time';
import { FolderOption, ListRow, PageRow, SortKey, ViewMode } from '../../utils/interface';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { Avatar } from '../../components/avatar/avatar';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';
import { WorkspaceService } from '../../services/workspace.service';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';

@Component({
  imports: [DatePipe, NgClass, NgIcon, RouterLink, HlmSelectImports, HlmTooltipImports, HlmDropdownMenuImports, Avatar, HlmAlertDialogImports, HlmDialogImports, LoadingShimmer],
  selector: 'app-all-pages',
  styleUrl: './all-pages.css',
  templateUrl: './all-pages.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideChevronDown,
      lucideChevronRight,
      lucideEllipsis,
      lucideFileText,
      lucideFolder,
      lucideFolderPlus,
      lucideLayoutGrid,
      lucideList,
      lucidePlus,
      lucideSearch,
      lucideSave,
      lucideTrash2
    }),
  ],
})
export class AllPages implements OnInit, OnDestroy {
  private readonly pages = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly actions = inject(PageActionService);
  private readonly workspace = inject(WorkspaceService);

  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');
  private readonly deleteDialog = viewChild(HlmAlertDialog);

  protected readonly fieldClass =
    'border-light-outline-variant dark:border-dark-outline-variant focus:border-light-primary focus:ring-light-primary dark:focus:border-dark-primary dark:focus:ring-dark-primary';
  protected readonly segIdle =
    'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
  protected readonly segActive =
    'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface';

  protected readonly rows = signal<PageRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
 
  protected readonly filter = signal('');
  protected readonly sort = signal<SortKey>('modified');
  protected readonly view = signal<ViewMode>('list');
  private readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly gridFolder = signal<string | null>(null);
 
  protected readonly renamingId = signal<string | null>(null);
  protected readonly renameValue = signal('');
  protected readonly moveTarget = signal<PageRow | null>(null);
  protected readonly moveDestination = signal('');
  protected readonly deleteTarget = signal<PageRow | null>(null);
  protected readonly deleteDescription = computed(() => {
    const row = this.deleteTarget();
    if (!row) return '';
    if (row.kind === 'folder') {
      const inside = this.countInside(row.id);
      return `Delete the folder "${row.title}" and the ${inside} ${inside === 1 ? 'item' : 'items'} inside it? This can't be undone.`;
    }
    return `Delete "${row.title}"? Its history is deleted too.`;
  });
 
  protected readonly myId = computed(() => this.auth.user()?.id ?? null);
  protected readonly isFiltering = computed(() => this.filter().trim() !== '');
 
  protected readonly folderCount = computed(() => this.rows().filter((r) => r.kind === 'folder').length);
  protected readonly pageCount = computed(() => this.rows().filter((r) => r.kind === 'page').length);
 
  private readonly byId = computed(() => new Map(this.rows().map((r) => [r.id, r])));
 
  /** Children of every folder (key null = top level), folders first, then the chosen sort. */
  private readonly children = computed(() => {
    const sort = this.sort();
    const compare = (a: PageRow, b: PageRow): number => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      if (sort === 'name') return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      const key = sort === 'created' ? 'created_at' : 'updated_at';
      return b[key].localeCompare(a[key]);
    };
    const map = new Map<string | null, PageRow[]>();
    for (const r of this.rows()) {
      const list = map.get(r.parent_id) ?? [];
      list.push(r);
      map.set(r.parent_id, list);
    }
    for (const list of map.values()) list.sort(compare);
    return map;
  });
 
  /** Matches while filtering: a flat list with each item's folder path. */
  private readonly matches = computed<ListRow[]>(() => {
    const q = this.filter().trim().toLowerCase();
    if (!q) return [];
    const children = this.children();
    return this.rows()
      .filter((r) => r.title.toLowerCase().includes(q))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((row) => ({
        row,
        depth: 0,
        childCount: children.get(row.id)?.length ?? 0,
        path: this.pathOf(row),
      }));
  });
 
  protected readonly listRows = computed<ListRow[]>(() => {
    if (this.isFiltering()) return this.matches();
 
    const children = this.children();
    const expanded = this.expanded();
    const out: ListRow[] = [];
    const walk = (parent: string | null, depth: number): void => {
      for (const row of children.get(parent) ?? []) {
        out.push({ row, depth, childCount: children.get(row.id)?.length ?? 0, path: '' });
        if (row.kind === 'folder' && expanded.has(row.id)) walk(row.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  });
 
  protected readonly gridRows = computed<ListRow[]>(() => {
    if (this.isFiltering()) return this.matches();
    const children = this.children();
    return (children.get(this.gridFolder()) ?? []).map((row) => ({
      row,
      depth: 0,
      childCount: children.get(row.id)?.length ?? 0,
      path: '',
    }));
  });
 
  protected readonly gridParentLabel = computed(() => {
    const folder = this.gridFolder() ? this.byId().get(this.gridFolder()!) : null;
    const parent = folder?.parent_id ? this.byId().get(folder.parent_id) : null;
    return parent ? `Back to ${parent.title}` : 'Back to All Pages';
  });
 
  /** Folders a page can move into: not itself, and not inside itself. */
  protected readonly folderOptions = computed<FolderOption[]>(() => {
    const moving = this.moveTarget();
    const children = this.children();
    const out: FolderOption[] = [{ id: null, label: 'Top level' }];
    const walk = (parent: string | null, depth: number): void => {
      for (const row of children.get(parent) ?? []) {
        if (row.kind !== 'folder' || row.id === moving?.id) continue; // skips its whole subtree
        out.push({ id: row.id, label: `${'\u2003'.repeat(depth)}${row.title}` });
        walk(row.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  });
 
  constructor() {
    // "New page" in the header lands in the folder you are looking at (grid view)
    effect(() => {
      this.actions.currentFolderId.set(this.view() === 'grid' && !this.isFiltering() ? this.gridFolder() : null);
    });
 
    // Focus the rename box when it appears
    effect(() => {
      const input = this.renameInput()?.nativeElement;
      if (input) {
        input.focus();
        input.select();
      }
    });
 
  }
 
  async ngOnInit(): Promise<void> {
    await this.load(true);
  }
 
  ngOnDestroy(): void {
    this.actions.currentFolderId.set(null);
  }
 
  protected canEdit(r: PageRow): boolean {
    return this.workspace.canWrite() && (this.isOwner(r) || r.allow_edit);
  }
 
  protected canDelete(r: PageRow): boolean {
    return this.workspace.canWrite() && this.isOwner(r);
  }
 
  protected isOwner(r: PageRow): boolean {
    return r.author_id === this.myId();
  }
 
  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }
 
  protected toggle(id: string): void {
    this.expanded.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
 
  protected openFolder(id: string): void {
    this.gridFolder.set(id);
    this.filter.set('');
  }
 
  protected gridUp(): void {
    const folder = this.gridFolder() ? this.byId().get(this.gridFolder()!) : null;
    this.gridFolder.set(folder?.parent_id ?? null);
  }
 
 
  protected ago(iso: string): string {
    return relativeTime(iso);
  }
 
  // ---- create ----
  protected async newFolder(parentId: string | null): Promise<void> {
    try {
      const id = await this.pages.create('folder', parentId, 'Untitled folder');
      await this.load(false);
      if (parentId) this.expanded.update((set) => new Set(set).add(parentId));
      this.startRename(this.byId().get(id) ?? null);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not create the folder.');
    }
  }
 
  // ---- rename ----
  protected startRename(row: PageRow | null): void {
    if (!row) return;
    this.renameValue.set(row.title);
    this.renamingId.set(row.id);
  }
 
  protected cancelRename(): void {
    this.renamingId.set(null);
  }
 
  protected async commitRename(): Promise<void> {
    const id = this.renamingId();
    if (!id) return;
    this.renamingId.set(null); // clears first, so the blur after Enter can't save twice
 
    const title = this.renameValue().trim();
    const current = this.byId().get(id);
    if (!title || !current || title === current.title) return;
 
    try {
      await this.pages.rename(id, title);
      this.rows.update((list) => list.map((r) => (r.id === id ? { ...r, title } : r)));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not rename.');
    }
  }
 
  // ---- move ----
  protected openMove(row: PageRow): void {
    this.moveDestination.set(row.parent_id ?? '');
    this.moveTarget.set(row);
  }
 
  protected closeMove(): void {
    this.moveTarget.set(null);
  }
 
  protected async confirmMove(): Promise<void> {
    const row = this.moveTarget();
    if (!row) return;
    const destination = this.moveDestination() || null;
    this.moveTarget.set(null);
    if (destination === row.parent_id) return;
 
    try {
      await this.pages.move(row.id, destination);
      if (destination) this.expanded.update((set) => new Set(set).add(destination));
      await this.load(false);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not move.');
    }
  }
 
  // ---- delete ----
  protected requestRemove(row: PageRow): void {
    this.deleteTarget.set(row);
  }
 
  protected async confirmDelete(): Promise<void> {
    const row = this.deleteTarget();
    if (!row) return;
    this.deleteDialog()?.close();
    this.deleteTarget.set(null);
    try {
      await this.pages.remove(row.id);
      await this.load(false);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not delete.');
    }
  }
 
  // ---- helpers ----
  private countInside(id: string): number {
    const kids = this.children().get(id) ?? [];
    return kids.reduce((total, kid) => total + 1 + this.countInside(kid.id), 0);
  }
 
  private pathOf(row: PageRow): string {
    const names: string[] = [];
    let parent = row.parent_id;
    while (parent) {
      const folder = this.byId().get(parent);
      if (!folder) break;
      names.unshift(folder.title);
      parent = folder.parent_id;
    }
    return names.join(' / ');
  }
 
  private async load(expandAll: boolean): Promise<void> {
    this.loading.set(true);
    try {
      const rows = await this.pages.list();
      this.rows.set(rows);
      if (expandAll) {
        this.expanded.set(new Set(rows.filter((r) => r.kind === 'folder').map((r) => r.id)));
      }
      this.error.set(null);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load pages.');
    } finally {
      this.loading.set(false);
    }
  }

  public readonly items = [
		{ label: 'Modified date', value: 'modified' },
		{ label: 'Name (A-Z)', value: 'name' },
		{ label: 'Created date', value: 'created' }
	];

	public readonly itemToString = (value: string) => this.items.find((item) => item.value === value)?.label || '';

  public readonly moveItemsToString = (value: string) =>
    this.folderOptions().find((item) => (item.id ?? '') === value)?.label || '';
}
