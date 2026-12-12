import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // Markdown
    // Theme
    provideAppInitializer(() => {
      inject(ThemeService);
    }),
    // Load login state before the first page renders
    provideAppInitializer(() => inject(AuthService).init()),
  ],
};
