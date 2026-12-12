import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';

@Component({
  imports: [],
  selector: 'app-reset-password',
  styleUrl: './reset-password.css',
  templateUrl: './reset-password.html',
})
export class ResetPassword {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly password = signal('');
  readonly confirm = signal('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async save(): Promise<void> {
    if (this.password().length < 8) {
      this.error.set('Password must be at least 8 characters.');
      return;
    }
    if (this.password() !== this.confirm()) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    const { error } = await this.auth.updatePassword(this.password());
    this.loading.set(false);

    if (error) this.error.set(error);
    else await this.router.navigateByUrl('/');
  }
}
