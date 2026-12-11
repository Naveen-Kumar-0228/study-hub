import { effect, Service, signal } from '@angular/core';
import { ThemeMode } from '../utils/interface';

const STORAGE_KEY = 'theme';

@Service()
export class ThemeService {
  readonly mode = signal<ThemeMode>(this.readSaved());

  readonly isDark = signal<boolean>(false);

  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');

  constructor() {
    effect(() => {
      this.mode();
      this.apply();
    });

    this.media.addEventListener('change', () => {
      this.apply();
    });
  }

  set(mode: ThemeMode): void {
    this.mode.set(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {}
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }

  private apply(): void {
    const dark = this.mode() === 'dark' || (this.mode() === 'system' && this.media.matches);
    this.isDark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
  }

  private readSaved(): ThemeMode {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch {}
    return 'system';
  }
}
