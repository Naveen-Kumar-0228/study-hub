import { computed, inject, Service, signal } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { Router } from '@angular/router';
import { Profile } from '../utils/interface';
import { AVATAR_MAX_SOURCE_BYTES, AVATAR_TYPES } from '../utils/constant';
import { squareAvatar } from '../utils/helper';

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
    changes: Partial<Pick<Profile, 'username' | 'default_editor_mode' | 'avatar_url'>>,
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

  async uploadAvatar(file: File): Promise<{ error: string | null }> {
    const id = this.user()?.id;
    if (!id) return { error: 'Not signed in.' };
    if (!AVATAR_TYPES.includes(file.type)) return { error: 'Choose a PNG, JPEG, WebP or GIF image.' };
    if (file.size > AVATAR_MAX_SOURCE_BYTES) return { error: 'That image is larger than 10 MB.' };
 
    let image: Blob;
    try {
      image = await squareAvatar(file);
    } catch {
      return { error: 'Could not read that image. Try a different one.' };
    }
 
    // A new file name each time, so browsers never show a cached old picture
    const path = `${id}/${Date.now()}.${image.type === 'image/webp' ? 'webp' : 'jpg'}`;
    const upload = await this.supabase.storage
      .from('avatars')
      .upload(path, image, { contentType: image.type, cacheControl: '31536000' });
    if (upload.error) return { error: upload.error.message };
 
    const previous = this.profile()?.avatar_url ?? null;
    const url = this.supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const saved = await this.updateProfile({ avatar_url: url });
    if (saved.error) {
      await this.supabase.storage.from('avatars').remove([path]); // don't leave an unused file behind
      return saved;
    }
 
    await this.deleteStoredAvatar(previous);
    return { error: null };
  }

  async removeAvatar(): Promise<{ error: string | null }> {
    const previous = this.profile()?.avatar_url ?? null;
    const saved = await this.updateProfile({ avatar_url: null });
    if (!saved.error) await this.deleteStoredAvatar(previous);
    return saved;
  }

   private async deleteStoredAvatar(url: string | null): Promise<void> {
    const marker = '/avatars/';
    const i = url ? url.indexOf(marker) : -1;
    if (!url || i < 0) return;
    const path = url.slice(i + marker.length).split('?')[0];
    await this.supabase.storage.from('avatars').remove([path]);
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
