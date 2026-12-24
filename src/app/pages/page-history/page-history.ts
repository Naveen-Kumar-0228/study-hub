import { AfterViewInit, ChangeDetectionStrategy, Component, computed, inject, OnDestroy, signal, TemplateRef, viewChild } from '@angular/core';
import { Block, Page, Revision } from '../../utils/interface';
import { diffLines } from 'diff';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { PageService } from '../../services/page.service';
import { AuthService } from '../../services/auth.service';
import { LayoutService } from '../../services/layout.service';
import { ContextualPanelService } from '../../services/contextual-panel.service';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';

const CONTEXT_LINES = 3;

function buildBlocks(before: string, after: string): Block[] {
  const blocks: Block[] = [];
  for (const part of diffLines(before, after)) {
    const text = part.value.replace(/\n$/, '');
    if (part.added) blocks.push({ kind: 'add', text });
    else if (part.removed) blocks.push({ kind: 'del', text });
    else {
      const lines = text.split('\n');
      if (lines.length > CONTEXT_LINES * 2 + 2) {
        blocks.push({ kind: 'same', text: lines.slice(0, CONTEXT_LINES).join('\n') });
        blocks.push({ kind: 'gap', text: `${lines.length - CONTEXT_LINES * 2} unchanged lines` });
        blocks.push({ kind: 'same', text: lines.slice(-CONTEXT_LINES).join('\n') });
      } else {
        blocks.push({ kind: 'same', text });
      }
    }
  }
  return blocks;
}

@Component({
  imports: [DatePipe, RouterLink, LoadingShimmer],
  selector: 'app-page-history',
  styleUrl: './page-history.css',
  templateUrl: './page-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHistory implements AfterViewInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pages = inject(PageService);
  private readonly auth = inject(AuthService);
  private readonly layout = inject(LayoutService);
  private readonly contextualPanel = inject(ContextualPanelService);

  protected readonly id = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly timelineIdle =
    'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container';
  protected readonly timelineActive =
    'border-light-primary dark:border-dark-primary bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';

  protected readonly page = signal<Page | null>(null);
  protected readonly revisions = signal<Revision[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly restoring = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly historyPanel = viewChild<TemplateRef<any>>('historyPanel');

  private readonly selectedIndex = computed(() =>
    this.revisions().findIndex((r) => r.id === this.selectedId()),
  );
  protected readonly selected = computed(() => this.revisions()[this.selectedIndex()] ?? null);
  // Revisions are newest first, so the previous version is the next item
  protected readonly previous = computed(() => this.revisions()[this.selectedIndex() + 1] ?? null);

  protected readonly blocks = computed(() => {
    const sel = this.selected();
    return sel ? buildBlocks(this.previous()?.body ?? '', sel.body) : [];
  });

  protected readonly titleChange = computed(() => {
    const sel = this.selected();
    const prev = this.previous();
    return sel && prev && sel.title !== prev.title ? { from: prev.title, to: sel.title } : null;
  });

  protected readonly isOwner = computed(() => this.page()?.author_id === this.auth.user()?.id);
  protected readonly canRestore = computed(() => {
    const p = this.page();
    const sel = this.selected();
    return (
      this.isOwner() &&
      !!p &&
      !!sel &&
      this.selectedIndex() > 0 &&
      (sel.body !== p.body || sel.title !== p.title)
    );
  });

  async ngOnInit(): Promise<void> {
    await this.load(this.route.snapshot.queryParamMap.get('rev'));
  }

  protected select(revisionId: string): void {
    this.selectedId.set(revisionId);
    void this.router.navigate([], { queryParams: { rev: revisionId }, replaceUrl: true });
  }

  protected async restore(): Promise<void> {
    const p = this.page();
    const sel = this.selected();
    if (!p || !sel) return;
    if (
      !confirm(
        'Restore this version? It becomes the current version and is saved as a new revision.',
      )
    )
      return;

    this.restoring.set(true);
    this.error.set(null);
    try {
      await this.pages.save(p.id, sel.title, sel.body, p.updated_at);
      await this.load(null);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not restore.');
    } finally {
      this.restoring.set(false);
    }
  }

  private async load(preferredRevisionId: string | null): Promise<void> {
    this.loading.set(true);
    try {
      const [page, revisions] = await Promise.all([
        this.pages.get(this.id),
        this.pages.listRevisions(this.id),
      ]);
      this.page.set(page);
      this.revisions.set(revisions);
      const wanted = revisions.find((r) => r.id === preferredRevisionId);
      this.selectedId.set((wanted ?? revisions[0])?.id ?? null);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load history.');
    } finally {
      this.loading.set(false);
    }
  }

  ngAfterViewInit(): void {
    this.layout.isContextualPanelVisible.set(true);
    const panel = this.historyPanel();
    if (panel) this.contextualPanel.setContent(panel);
  }

  ngOnDestroy(): void {
    this.layout.isContextualPanelVisible.set(false);
    this.contextualPanel.clearContent();
  }
}
