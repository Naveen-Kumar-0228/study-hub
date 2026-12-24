import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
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
  readonly contextualPanelMobileOpen = signal(false);
  private readonly contextualPanelMedia = window.matchMedia('(min-width: 1280px)');
  readonly contextualPanelDesktop = signal(this.contextualPanelMedia.matches);
  readonly contextualPanelOpen = computed(() =>
    this.contextualPanelDesktop() ? !this.contextualPanelCollapsed() : this.contextualPanelMobileOpen(),
  );

  constructor() {
    const onBreakpointChange = (event: MediaQueryListEvent) => {
      this.contextualPanelDesktop.set(event.matches);
      this.contextualPanelMobileOpen.set(false);
    };
    this.contextualPanelMedia.addEventListener('change', onBreakpointChange);
    inject(DestroyRef).onDestroy(() =>
      this.contextualPanelMedia.removeEventListener('change', onBreakpointChange),
    );

    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.mobileOpen.set(false);
        this.contextualPanelMobileOpen.set(false);
      });
  }

  toggleSidebar(): void {
    if (window.matchMedia('(min-width: 1024px)').matches) this.collapsed.update((v) => !v);
    else {
      this.mobileOpen.update((v) => !v);
      if (this.mobileOpen()) this.contextualPanelMobileOpen.set(false);
    }
  }

  toggleContextualPanel(): void {
    if (this.contextualPanelDesktop()) {
      this.contextualPanelCollapsed.update((v) => !v);
    } else {
      this.contextualPanelMobileOpen.update((v) => !v);
      if (this.contextualPanelMobileOpen()) this.mobileOpen.set(false);
    }
  }

  closeContextualPanelMobile(): void {
    this.contextualPanelMobileOpen.set(false);
  }

  closeMobile(): void {
    this.mobileOpen.set(false);
  }

  async loadMemberCount(): Promise<void> {
    const { count } = await this.sb.from('profiles').select('id', { count: 'exact', head: true });
    this.memberCount.set(count ?? null);
  }
}
