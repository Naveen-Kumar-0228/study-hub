import { inject, Service, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { SupabaseService } from './supabase.service';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Service()
export class LayoutService {
  private readonly router = inject(Router);
  private readonly sb = inject(SupabaseService).client;

  readonly collapsed = signal(false);
  readonly mobileOpen = signal(false);
  readonly memberCount = signal<number | null>(null);

  readonly contextualPanelCollapsed = signal(false);
  readonly isContextualPanelVisible = signal(false);

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.mobileOpen.set(false);
      });
  }

  toggleSidebar(): void {
    if (window.matchMedia('(min-width: 1024px)').matches) this.collapsed.update((v) => !v);
    else this.mobileOpen.update((v) => !v);
  }

  toggleContextualPanel(): void {
    this.contextualPanelCollapsed.update((v) => !v);
  }

  closeMobile(): void {
    this.mobileOpen.set(false);
  }

  async loadMemberCount(): Promise<void> {
    const { count } = await this.sb.from('profiles').select('id', { count: 'exact', head: true });
    this.memberCount.set(count ?? null);
  }
}
