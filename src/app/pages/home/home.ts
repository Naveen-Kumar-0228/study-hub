import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HomeService } from '../../services/home.service';
import { AuthService } from '../../services/auth.service';
import { WorkspaceService } from '../../services/workspace.service';
import { ActivityItem, HomePage, QuickNote, RecentEdit } from '../../utils/interface';
import { relativeTime } from '../../shared/time';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideFileText, lucideStar, lucideZap } from '@ng-icons/lucide';
import { Avatar } from '../../components/avatar/avatar';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';

@Component({
  imports: [NgIcon, RouterLink, Avatar, LoadingShimmer],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideFileText, lucideStar, lucideZap })],
})
export class Home {
  private readonly home = inject(HomeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly workspace = inject(WorkspaceService);

  // Shared looks, so every card and row matches
  protected readonly card =
    'rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container';
  protected readonly row =
    'flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high';

  protected readonly saveKeys = /Mac|iPhone|iPad/i.test(navigator.userAgent)
    ? 'Cmd+Enter'
    : 'Ctrl+Enter';

  protected readonly favorites = signal<HomePage[]>([]);
  protected readonly opened = signal<HomePage[]>([]);
  protected readonly edited = signal<RecentEdit[]>([]);
  protected readonly activity = signal<ActivityItem[]>([]);
  protected readonly quickNotes = signal<QuickNote[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  // Quick capture
  protected readonly text = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly lastSaved = signal<{ id: string; title: string } | null>(null);
  protected readonly canSave = computed(
    () => this.text().trim().length > 0 && !this.saving() && this.workspace.canWrite(),
  );

  protected readonly name = computed(
    () => this.auth.profile()?.username ?? this.auth.user()?.email?.split('@')[0] ?? '',
  );

  protected readonly greeting = computed(() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  });

  async ngOnInit(): Promise<void> {
    const results = await Promise.allSettled([
      this.home.favorites(),
      this.home.recentlyOpened(),
      this.home.recentlyEdited(),
      this.home.activity(),
      this.home.quickNotes(),
      this.workspace.loadMembers(),
    ]);

    const [favorites, opened, edited, activity, quick] = results;
    if (favorites.status === 'fulfilled') this.favorites.set(favorites.value);
    if (opened.status === 'fulfilled') this.opened.set(opened.value);
    if (edited.status === 'fulfilled') this.edited.set(edited.value);
    if (activity.status === 'fulfilled') this.activity.set(activity.value);
    if (quick.status === 'fulfilled') this.quickNotes.set(quick.value);

    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    this.loadError.set(failed ? String(failed.reason?.message ?? failed.reason) : null);
    this.loading.set(false);
  }

  protected ago(iso: string): string {
    return iso ? relativeTime(iso) : '';
  }

  protected isOwner(memberId: string): boolean {
    return this.workspace.workspace()?.owner_id === memberId;
  }

  protected roleLabel(memberId: string): string {
    const w = this.workspace.workspace();
    if (w?.owner_id === memberId) return 'Owner';
    return w?.allow_member_edit === false ? 'Read only' : 'Can edit';
  }

  protected onCaptureKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void this.save(false);
    }
  }

  protected async save(openAfter: boolean): Promise<void> {
    if (!this.canSave()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const note = await this.home.createQuickNote(this.text().trim());
      this.text.set('');
      this.lastSaved.set(note);
      if (openAfter) {
        await this.router.navigate(['/pages', note.id, 'edit']);
      } else {
        this.quickNotes.set(await this.home.quickNotes());
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save the note.');
    } finally {
      this.saving.set(false);
    }
  }
}
