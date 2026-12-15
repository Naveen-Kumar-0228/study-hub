import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideClipboardList,
  lucideClock,
  lucideFiles,
  lucideGitFork,
  lucideHouse,
  lucideLayers,
  lucideLayoutTemplate,
  lucideLibrary,
  lucideMoon,
  lucideSearch,
  lucideSettings,
  lucideSquarePen,
  lucideStar,
  lucideSun,
  lucideTrash2,
  lucideTrendingUp,
  lucideUsers,
  lucideX,
  lucideZap,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AuthService } from '../../services/auth.service';
import { LayoutService } from '../../services/layout.service';
import { ThemeService } from '../../services/theme';
import { APP_NAME, WORKSPACE_NAME } from '../../utils/constant';
import { PageActionService } from '../../services/page-action.service';
import { WorkspaceService } from '../../services/workspace.service';
import { Avatar } from '../avatar/avatar';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
}

@Component({
  imports: [NgIcon, RouterLink, RouterLinkActive, HlmButtonImports, NgClass, NgTemplateOutlet, Avatar],
  selector: 'app-sidebar',
  styleUrl: './sidebar.css',
  templateUrl: './sidebar.html',
  providers: [
    provideIcons({
      lucideClipboardList,
      lucideClock,
      lucideFiles,
      lucideGitFork,
      lucideHouse,
      lucideLayers,
      lucideLayoutTemplate,
      lucideLibrary,
      lucideMoon,
      lucideSearch,
      lucideSettings,
      lucideSquarePen,
      lucideStar,
      lucideSun,
      lucideTrash2,
      lucideTrendingUp,
      lucideUsers,
      lucideX,
      lucideZap,
    }),
  ],
})
export class Sidebar {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly layout = inject(LayoutService);
  protected readonly actions = inject(PageActionService);

  protected readonly appName = APP_NAME;
  protected readonly workspace = inject(WorkspaceService);
  protected readonly workspaceName = this.workspace.name;
  protected readonly brandInitial = APP_NAME.charAt(0).toUpperCase();

  protected readonly navIdle =
    'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface';
  protected readonly navActive =
    'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
  protected readonly iconActive = 'text-light-primary dark:text-dark-primary';

  protected readonly primaryNav: NavItem[] = [
    { path: '/home', label: 'Home', icon: 'lucideHouse', exact: true },
    { path: '/quick-notes', label: 'Quick Notes', icon: 'lucideZap' },
    { path: '/pages', label: 'All Pages', icon: 'lucideFiles' },
    { path: '/favorites', label: 'Favorites', icon: 'lucideStar' },
    { path: '/recent', label: 'Recent', icon: 'lucideClock' },
    { path: '/templates', label: 'Templates', icon: 'lucideLayoutTemplate' },
    { path: '/graph', label: 'Graph', icon: 'lucideGitFork' },
    { path: '/trash', label: 'Trash', icon: 'lucideTrash2' },
  ];

  protected readonly learnNav: NavItem[] = [
    { path: '/review', label: 'Review', icon: 'lucideLayers' },
    { path: '/practice', label: 'Practice log', icon: 'lucideClipboardList' },
    { path: '/progress', label: 'Progress', icon: 'lucideTrendingUp' },
  ];

  protected readonly membersNav: NavItem = {
    path: '/settings/workspace',
    label: 'Workspace Members',
    icon: 'lucideUsers',
  };
  protected readonly settingsNav: NavItem = {
    path: '/settings',
    label: 'Settings',
    icon: 'lucideSettings',
    exact: true,
  };

  protected readonly rail = computed(() => this.layout.collapsed());

  protected readonly asideClass = computed(
    () => `${this.layout.mobileOpen() ? 'flex' : 'hidden'} lg:flex ${this.rail() ? 'lg:w-16' : ''}`,
  );
  protected readonly displayName = computed(
    () => this.auth.profile()?.username ?? this.auth.user()?.email ?? '',
  );
  protected readonly initials = computed(() => this.displayName().slice(0, 2).toUpperCase());
}
