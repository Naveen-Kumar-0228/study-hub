import { Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideEye,
  lucideEyeOff,
  lucideLock,
  lucideMail,
  lucideMailCheck,
} from '@ng-icons/lucide';
import { NgClass } from '@angular/common';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

@Component({
  imports: [HlmCardImports, HlmLabelImports, HlmInputImports, HlmButtonImports, NgIcon, NgClass],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
  providers: [
    provideIcons({
      lucideMail,
      lucideLock,
      lucideMailCheck,
      lucideArrowLeft,
      lucideEye,
      lucideEyeOff,
    }),
  ],
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly mode = signal<'signin' | 'reset'>('signin');
  readonly email = signal('');
  readonly password = signal('');
  readonly showPassword = signal(false);
  readonly loading = signal(false);
  readonly sent = signal(false);
  readonly error = signal<string | null>(null);

  protected readonly emailTouched = signal(false);
  private readonly submitted = signal(false);

  protected readonly fieldOk =
    'border-light-outline-variant dark:border-dark-outline-variant ' +
    'focus:border-light-primary focus:ring-light-primary ' +
    'dark:focus:border-dark-primary dark:focus:ring-dark-primary';

  protected readonly fieldBad =
    'border-light-error dark:border-dark-error ' +
    'focus:border-light-error focus:ring-light-error ' +
    'dark:focus:border-dark-error dark:focus:ring-dark-error';

  protected readonly emailError = computed(() => {
    const value = this.email().trim();
    if (!value) return 'Enter your email address.';
    if (!isValidEmail(value)) return 'Enter a valid email address, like name@example.com.';
    return null;
  });

  protected readonly showEmailError = computed(
    () => (this.emailTouched() || this.submitted()) && this.emailError() !== null,
  );

  protected readonly passwordError = computed(() =>
    this.password() ? null : 'Enter your password.',
  );

  protected readonly showPasswordError = computed(
    () => this.submitted() && this.passwordError() !== null,
  );

  setMode(mode: 'signin' | 'reset'): void {
    this.mode.set(mode);
    this.error.set(null);
    this.sent.set(false);
    this.submitted.set(false);
    this.emailTouched.set(false);
  }

  async signIn(): Promise<void> {
    if (!this.email()) return;

    this.loading.set(true);
    this.error.set(null);

    const { error } = await this.auth.signIn(this.email(), this.password());

    this.loading.set(false);
    if (error) this.error.set(error);
    else await this.router.navigate(['/']);
  }

  async sendReset(): Promise<void> {
    if (!this.email()) return;

    this.loading.set(true);
    this.error.set(null);

    const { error } = await this.auth.sendPasswordReset(this.email());

    this.loading.set(false);
    if (error) this.error.set(error);
    else this.sent.set(true);
  }
}
