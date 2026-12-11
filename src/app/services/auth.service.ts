import { computed, inject, Service, signal } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { Router } from '@angular/router';
import { Profile } from '../utils/interface';

@Service()
export class AuthService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(null);
  readonly profile = signal<Profile | null>(null);
  readonly user = computed(() => this.session()?.user ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);

  async init(): Promise<void> {
    const { data } = await this.supabase.auth.getSession();
    this.session.set(data.session);
    if (data.session) {
      await this.loadProfile(data.session.user.id);
    }

    this.supabase.auth.onAuthStateChange(async (_event, session) => {
      this.session.set(session);
      if (session) {
        setTimeout(() => this.loadProfile(session.user.id), 0);
      } else {
        this.profile.set(null);
      }
    });
  }

  private async loadProfile(userId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, username, email, avatar_url, default_editor_mode')
      .eq('id', userId)
      .single();

    if (!error) this.profile.set(data as Profile);
  }

  async updateProfile(
    changes: Partial<Pick<Profile, 'username' | 'default_editor_mode'>>,
  ): Promise<{ error: string | null }> {
    const id = this.user()?.id;
    if (!id) return { error: 'Not signed in.' };

    const { error } = await this.supabase.from('profiles').update(changes).eq('id', id);
    if (error) {
      // 23505 = unique violation: another person already uses that name
      return { error: error.code === '23505' ? 'That name is already taken.' : error.message };
    }
    this.profile.update((p) => (p ? { ...p, ...changes } : p));
    return { error: null };
  }

  async signIn(email: string, password: string): Promise<{ error: string | null }> {
    const { error } = await this.supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  async sendPasswordReset(email: string): Promise<{ error: string | null }> {
    const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error?.message ?? null };
  }

  async updatePassword(password: string): Promise<{ error: string | null }> {
    const { error } = await this.supabase.auth.updateUser({ password });
    return { error: error?.message ?? null };
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
    await this.router.navigate(['/login']);
  }
}
