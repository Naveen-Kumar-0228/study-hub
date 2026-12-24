import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guard';
import { unsavedChangesGuard } from './guards/unsaved.guard';

const placeholder = () => import('./pages/placeholder/placeholder').then((m) => m.Placeholder);

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: 'reset-password',
    canActivate: [authGuard],
    title: 'Reset Password',
    loadComponent: () =>
      import('./pages/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: '',
    canActivate: [authGuard],
    title: 'Noto',
    loadComponent: () => import('./pages/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      // Workspace routes
      {
        path: 'home',
        title: 'Home | Noto',
        loadComponent: () => import('./pages/home/home').then((m) => m.Home),
        data: { title: 'Home' },
      },
      {
        path: 'quick-notes',
        loadComponent: () => import('./pages/quick-notes/quick-notes').then((m) => m.QuickNotes),
        data: {
          title: 'Quick Notes',
          blurb: 'Private scratch notes you can move into shared pages.',
        },
      },
      {
        path: 'pages',
        loadComponent: () => import('./pages/all-pages/all-pages').then((m) => m.AllPages),
        data: { title: 'All Pages', blurb: 'Every page and folder, sortable, as a list or grid.' },
      },
      {
        // Reading view
        path: 'pages/:id',
        loadComponent: () => import('./pages/page-reader/page-reader').then((m) => m.PageReader),
        data: { title: 'Page' },
      },
      {
        // Writing view
        path: 'pages/:id/edit',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./pages/page-editor/page-editor').then((m) => m.PageEditor),
        data: { title: 'Edit page' },
      },
      {
        path: 'pages/:id/history',
        loadComponent: () => import('./pages/page-history/page-history').then((m) => m.PageHistory),
        data: { title: 'Version History' },
      },
      {
        path: 'favorites',
        loadComponent: placeholder,
        data: { title: 'Favorites', blurb: 'Pages you starred.' },
      },
      {
        path: 'recent',
        loadComponent: placeholder,
        data: { title: 'Recent', blurb: 'Pages you opened or edited lately.' },
      },
      {
        path: 'templates',
        loadComponent: placeholder,
        data: { title: 'Templates', blurb: 'Start a page from a ready-made structure.' },
      },
      {
        path: 'graph',
        loadComponent: placeholder,
        data: { title: 'Graph', blurb: 'How your pages link to each other.' },
      },
      {
        path: 'trash',
        loadComponent: placeholder,
        data: { title: 'Trash', blurb: 'Deleted pages you can restore.' },
      },
      {
        path: 'settings',
        pathMatch: 'full',
        loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings),
        data: { title: 'Settings', blurb: 'Profile, theme, editor defaults, and shortcuts.' },
      },
      {
        path: 'settings/workspace',
        loadComponent: () => import('./pages/workspace-settings/workspace-settings').then((m) => m.WorkspaceSettings),
        data: { title: 'Workspace Settings', blurb: 'Members, permissions, and storage.' },
      },

      // Learning routes
      {
        path: 'review',
        loadComponent: placeholder,
        data: { title: 'Review today', blurb: 'Your due flashcards will appear here.' },
      },
      {
        path: 'notifications',
        loadComponent: () => import('./pages/notifications/notifications').then((m) => m.Notifications),
        data: { title: 'Notifications', blurb: 'Your recent notifications.' },
      },
      {
        path: 'practice',
        loadComponent: placeholder,
        data: { title: 'Practice log', blurb: 'Log what you practiced and what went wrong.' },
      },
      {
        path: 'progress',
        loadComponent: placeholder,
        data: { title: 'Progress', blurb: 'Streaks and your weakest topics will appear here.' },
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
