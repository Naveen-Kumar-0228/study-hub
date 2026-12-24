import { NgClass } from '@angular/common';
import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  inject,
  viewChild,
  ElementRef,
  computed,
  signal,
  effect,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserPlus } from '@ng-icons/lucide';
import { WorkspaceService } from '../../services/workspace.service';
import { AuthService } from '../../services/auth.service';
import { Avatar } from '../../components/avatar/avatar';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';

@Component({
  imports: [NgClass, NgIcon, Avatar, LoadingShimmer],
  selector: 'app-workspace-settings',
  styleUrl: './workspace-settings.css',
  templateUrl: './workspace-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideUserPlus })],
})
export class WorkspaceSettings implements OnInit {
  protected readonly workspace = inject(WorkspaceService);
  private readonly auth = inject(AuthService);

  private readonly inviteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('inviteDialog');

  protected readonly card =
    'rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface';
  private readonly fieldBase =
    'w-full rounded border bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 read-only:bg-light-surface-container read-only:text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:read-only:bg-dark-surface-container-low dark:read-only:text-dark-on-surface-variant';
  protected readonly fieldOk = `${this.fieldBase} border-light-outline-variant dark:border-dark-outline-variant focus:border-light-primary focus:ring-light-primary dark:focus:border-dark-primary dark:focus:ring-dark-primary`;
  protected readonly fieldBad = `${this.fieldBase} border-light-error dark:border-dark-error focus:border-light-error focus:ring-light-error dark:focus:border-dark-error dark:focus:ring-dark-error`;
  protected readonly primaryBtn =
    'rounded bg-light-primary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';
  protected readonly secondaryBtn =
    'rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-surface hover:bg-light-surface-container dark:border-dark-outline-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';
  protected readonly trackOn = 'bg-light-primary dark:bg-dark-primary';
  protected readonly trackOff = 'bg-light-outline dark:bg-dark-outline';

  protected readonly me = computed(() => this.auth.user()?.id ?? null);

  // Drafts
  protected readonly name = signal(this.workspace.workspace()?.name ?? '');
  protected readonly description = signal(this.workspace.workspace()?.description ?? '');
  protected readonly savingGeneral = signal(false);
  protected readonly generalSaved = signal(false);
  protected readonly savingPerm = signal(false);
  protected readonly permError = signal<string | null>(null);
  protected readonly inviteOpen = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly nameInvalid = computed(() => this.name().trim().length === 0);
  protected readonly generalDirty = computed(() => {
    const w = this.workspace.workspace();
    return !!w && (this.name().trim() !== w.name || this.description().trim() !== w.description);
  });

  constructor() {
    // Fill the form once the workspace has loaded (it may arrive after this page opens)
    effect(() => {
      const w = this.workspace.workspace();
      if (w) {
        this.name.set(w.name);
        this.description.set(w.description);
      }
    });

    effect(() => {
      const el = this.inviteDialog().nativeElement;
      if (this.inviteOpen()) {
        if (!el.open) el.showModal();
      } else if (el.open) {
        el.close();
      }
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await Promise.all([this.workspace.load(), this.workspace.loadMembers()]);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : 'Could not load workspace settings.');
    } finally {
      this.loading.set(false);
    }
  }

  protected roleLabel(memberId: string): string {
    const w = this.workspace.workspace();
    if (w?.owner_id === memberId) return 'Owner';
    return w?.allow_member_edit ? 'Can edit' : 'Read only';
  }

  protected roleClass(memberId: string): string {
    const w = this.workspace.workspace();
    if (w?.owner_id === memberId) {
      return 'border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary';
    }
    return w?.allow_member_edit
      ? 'border-success/40 bg-success-container text-on-success-container'
      : 'border-light-outline-variant bg-light-surface-container text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
  }

  protected async saveGeneral(): Promise<void> {
    this.savingGeneral.set(true);
    this.generalSaved.set(false);
    const { error } = await this.workspace.update({
      name: this.name().trim(),
      description: this.description().trim(),
    });
    this.savingGeneral.set(false);
    if (error) alert(error);
    else this.generalSaved.set(true);
  }

  protected async togglePermission(): Promise<void> {
    const w = this.workspace.workspace();
    if (!w || !this.workspace.isOwner()) return;
    this.savingPerm.set(true);
    this.permError.set(null);
    const { error } = await this.workspace.setAllowMemberEdit(!w.allow_member_edit);
    this.savingPerm.set(false);
    if (error) this.permError.set(error);
  }
}
