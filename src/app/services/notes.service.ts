import { inject, Service } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { QuickNote } from '../utils/interface';
import { AuthService } from './auth.service';

@Service()
export class Notes {
  private readonly supabase = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);

  /** Your private notes, newest first. */
  async quickNotes(limit = 3): Promise<QuickNote[]> {
    const userId = this.auth.user()?.id;

    if (!userId) return [];
    const { data, error } = await this.supabase
      .from('pages')
      .select('id, title, updated_at')
      .eq('kind', 'page')
      .eq('visibility', 'private')
      .eq('author_id', userId)
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return ((data ?? []) as { id: string; title: string; updated_at: string }[]).map((n) => ({
      id: n.id,
      title: n.title,
      at: n.updated_at,
    }));
  }

  /** Saves text as a private note. The first line becomes its title. */
  async createQuickNote(title: string, body: string): Promise<{ id: string; title: string }> {
    const { data, error } = await this.supabase
      .from('pages')
      .insert({ kind: 'page', visibility: 'private', title, body })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return { id: data.id as string, title };
  }

  /** Deletes a private note by its ID. */
  async deleteQuickNote(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('pages')
      .delete()
      .eq('id', id);
    if (error) throw new Error(error.message);
  }
}
