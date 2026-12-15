import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLogOut, lucideMonitor, lucideMoon, lucideSun } from '@ng-icons/lucide';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme';
import { WorkspaceService } from '../../services/workspace.service';
import { EditorModePref, ThemeOption } from '../../utils/interface';
import { Avatar } from '../../components/avatar/avatar';

@Component({
  imports: [NgClass, NgIcon, Avatar],
  selector: 'app-settings',
  styleUrl: './settings.css',
  templateUrl: './settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideLogOut, lucideMonitor, lucideMoon, lucideSun })],
})
export class Settings {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly workspace = inject(WorkspaceService);

  // One full color set at a time, so the error state is never overridden
  protected readonly card =
    'rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface';
  private readonly fieldBase =
    'w-full rounded border bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 dark:bg-dark-surface-container dark:text-dark-on-surface';
  protected readonly fieldOk = `${this.fieldBase} border-light-outline-variant dark:border-dark-outline-variant focus:border-light-primary focus:ring-light-primary dark:focus:border-dark-primary dark:focus:ring-dark-primary`;
  protected readonly fieldBad = `${this.fieldBase} border-light-error dark:border-dark-error focus:border-light-error focus:ring-light-error dark:focus:border-dark-error dark:focus:ring-dark-error`;
  protected readonly fieldReadonly = `${this.fieldBase} border-light-outline-variant bg-light-surface-container text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant`;
  protected readonly choiceIdle =
    'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high';
  protected readonly choiceActive =
    'border-light-primary dark:border-dark-primary bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
  protected readonly primaryBtn =
    'rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';
  protected readonly secondaryBtn =
    'rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-surface hover:bg-light-surface-container dark:border-dark-outline-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';
  protected readonly dangerBtn =
    'inline-flex items-center gap-1.5 rounded border border-light-error px-gutter-md py-gutter-sm font-label text-label-lg text-light-error hover:bg-light-error-container dark:border-dark-error dark:text-dark-error dark:hover:bg-dark-error-container/40';

  protected readonly themes: ThemeOption[] = [
    { value: 'light', label: 'Light', icon: 'lucideSun' },
    { value: 'dark', label: 'Dark', icon: 'lucideMoon' },
    { value: 'system', label: 'System', icon: 'lucideMonitor' },
  ];

  protected readonly editorModes: { value: EditorModePref; label: string }[] = [
    { value: 'split', label: 'Split view (source and preview)' },
    { value: 'source', label: 'Markdown source' },
  ];

  protected readonly shortcuts = (() => {
    const mod = /Mac|iPhone|iPad/i.test(navigator.userAgent) ? 'Cmd' : 'Ctrl';
    return [
      { action: 'Save page', keys: `${mod}+S` },
      { action: 'Edit the page you are reading', keys: 'E' },
      { action: 'Toggle sidebar', keys: `${mod}+\\` },
      { action: 'Bold (in the editor)', keys: `${mod}+B` },
      { action: 'Italic (in the editor)', keys: `${mod}+I` },
      { action: 'Insert link (in the editor)', keys: `${mod}+K` },
    ];
  })();

  protected readonly name = signal(this.auth.profile()?.username ?? '');
  // The editor has two layouts now. An older "read" choice counts as Split.
  protected readonly mode = signal<EditorModePref>(
    this.auth.profile()?.default_editor_mode === 'source' ? 'source' : 'split',
  );
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly nameInvalid = computed(() => {
    const n = this.name().trim();
    return n.length < 2 || n.length > 30;
  });
  protected readonly dirty = computed(() => {
    const p = this.auth.profile();
    return !!p && (this.name().trim() !== p.username || this.mode() !== (p.default_editor_mode === 'source' ? 'source' : 'split'));
  });

  // Profile picture
  protected readonly avatarBusy = signal(false);
  protected readonly avatarError = signal<string | null>(null);

  // Password form
  protected readonly pwOpen = signal(false);
  protected readonly pwSaving = signal(false);
  protected readonly pwDone = signal(false);
  protected readonly pwError = signal<string | null>(null);
  protected readonly newPw = signal('');
  protected readonly confirmPw = signal('');

  protected async save(): Promise<void> {
    if (this.nameInvalid()) {
      this.error.set('Your display name must be 2 to 30 characters.');
      return;
    }
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);

    const { error } = await this.auth.updateProfile({
      username: this.name().trim(),
      default_editor_mode: this.mode(),
    });

    this.saving.set(false);
    if (error) this.error.set(error);
    else this.saved.set(true);
  }

  protected async onAvatarPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again still fires
    if (!file) return;

    this.avatarBusy.set(true);
    this.avatarError.set(null);
    const { error } = await this.auth.uploadAvatar(file);
    this.avatarBusy.set(false);
    if (error) this.avatarError.set(error);
  }

  protected async removeAvatar(): Promise<void> {
    this.avatarBusy.set(true);
    this.avatarError.set(null);
    const { error } = await this.auth.removeAvatar();
    this.avatarBusy.set(false);
    if (error) this.avatarError.set(error);
  }

  protected openPassword(): void {
    this.pwDone.set(false);
    this.pwError.set(null);
    this.newPw.set('');
    this.confirmPw.set('');
    this.pwOpen.set(true);
  }

  protected closePassword(): void {
    this.pwOpen.set(false);
  }

  protected async changePassword(): Promise<void> {
    if (this.newPw().length < 8) {
      this.pwError.set('Password must be at least 8 characters.');
      return;
    }
    if (this.newPw() !== this.confirmPw()) {
      this.pwError.set('Passwords do not match.');
      return;
    }

    this.pwSaving.set(true);
    this.pwError.set(null);
    const { error } = await this.auth.updatePassword(this.newPw());
    this.pwSaving.set(false);

    if (error) {
      this.pwError.set(error);
    } else {
      this.pwOpen.set(false);
      this.pwDone.set(true);
    }
  }
}
