import { inject, Service } from '@angular/core';
import { ActivityItem, HomePage, Person, QuickNote, RawPageRef, RecentEdit } from '../utils/interface';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { plainSnippet, titleFromText } from '../utils/helper';
import { LinkService } from './link.service';

@Service()
export class HomeService {
  private readonly sb = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);
  private readonly links = inject(LinkService);

  /** Pages you starred, most recently starred first. */
  async favorites(limit = 3): Promise<HomePage[]> {
    const { data, error } = await this.sb
      .from('page_favorites')
      .select(
        'created_at, page:pages!inner(id, title, body, updated_at, parent:pages!parent_id(title))',
      )
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return ((data ?? []) as unknown as { page: RawPageRef }[]).map(({ page }) => ({
      id: page.id,
      title: page.title,
      folder: page.parent?.title ?? null,
      at: page.updated_at ?? '',
      snippet: plainSnippet(page.body ?? ''),
    }));
  }

  async recentlyOpened(limit = 5): Promise<HomePage[]> {
    const { data, error } = await this.sb
      .from('page_views')
      .select('viewed_at, page:pages!inner(id, title, visibility, parent:pages!parent_id(title))')
      .eq('page.visibility', 'shared')
      .order('viewed_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return ((data ?? []) as unknown as { viewed_at: string; page: RawPageRef }[]).map((row) => ({
      id: row.page.id,
      title: row.page.title,
      folder: row.page.parent?.title ?? null,
      at: row.viewed_at,
      snippet: '',
    }));
  }

  async recentlyEdited(limit = 5): Promise<RecentEdit[]> {
    const { data, error } = await this.sb
      .from('pages')
      .select(
        'id, title, updated_at, editor:profiles!last_edited_by(username, avatar_url), author:profiles!author_id(username, avatar_url)',
      )
      .eq('kind', 'page')
      .eq('visibility', 'shared')
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return (
      (data ?? []) as unknown as {
        id: string;
        title: string;
        updated_at: string;
        editor: Person;
        author: Person;
      }[]
    ).map((row) => {
      const who = row.editor ?? row.author;
      return {
        id: row.id,
        title: row.title,
        editorName: who?.username ?? 'unknown',
        editorAvatar: who?.avatar_url ?? null,
        at: row.updated_at,
      };
    });
  }

  /** Who changed which page, newest first (from the saved revisions). */
  async activity(limit = 6): Promise<ActivityItem[]> {
    const { data, error } = await this.sb
      .from('page_revisions')
      .select(
        'id, created_at, editor:profiles!editor_id(username, avatar_url), page:pages!inner(id, title, created_at, visibility)',
      )
      .eq('page.visibility', 'shared')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return (
      (data ?? []) as unknown as {
        id: string;
        created_at: string;
        editor: Person;
        page: RawPageRef;
      }[]
    ).map((row) => {
      // The first revision of a page is written when it is created
      const created =
        Math.abs(
          new Date(row.created_at).getTime() - new Date(row.page.created_at ?? '').getTime(),
        ) < 5000;
      return {
        id: row.id,
        actorName: row.editor?.username ?? 'unknown',
        actorAvatar: row.editor?.avatar_url ?? null,
        pageId: row.page.id,
        pageTitle: row.page.title,
        verb: created ? 'created' : 'updated',
        at: row.created_at,
      };
    });
  }

  /** Your private notes, newest first. */
  async quickNotes(limit = 3): Promise<QuickNote[]> {
    const userId = this.auth.user()?.id;
    if (!userId) return [];
    const { data, error } = await this.sb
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
  async createQuickNote(text: string): Promise<{ id: string; title: string }> {
    const title = titleFromText(text);
    const { data, error } = await this.sb
      .from('pages')
      .insert({ kind: 'page', visibility: 'private', title, body: text })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    const id = data.id as string;
    if (text.includes('[[')) await this.links.sync(id, text); // an extra: never fails the note
    return { id, title };
  }
}
