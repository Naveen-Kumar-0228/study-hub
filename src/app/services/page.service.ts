import { inject, Service } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  Page,
  PageKind,
  PageRow,
  RawPage,
  RawRevision,
  RawRow,
  Revision,
  Visibility,
} from '../utils/interface';
import { AuthService } from './auth.service';
import { LinkService } from './link.service';

export class ConflictError extends Error {}

const ROW_SELECT = `
  id, parent_id, kind, title, allow_edit, visibility, author_id, created_at, updated_at,
  author:profiles!author_id(username, avatar_url)
`;

const PAGE_SELECT = `
  id, parent_id, kind, title, body, visibility, allow_edit, author_id, created_at, updated_at,
  author:profiles!author_id(username, avatar_url),
  editor:profiles!last_edited_by(username)
`;

@Service()
export class PageService {
  private readonly sb = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);
  private readonly links = inject(LinkService);

  async list(): Promise<PageRow[]> {
    // Shared pages only: your private quick notes are not part of the tree
    const { data, error } = await this.sb.from('pages').select(ROW_SELECT).eq('visibility', 'shared');
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as RawRow[]).map((r) => this.toRow(r));
  }

  async get(id: string): Promise<Page | null> {
    const { data, error } = await this.sb
      .from('pages')
      .select(PAGE_SELECT)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;

    const r = data as unknown as RawPage;
    return { ...this.toRow(r), body: r.body, visibility: r.visibility, editorName: r.editor?.username ?? null };
  }

  async create(kind: PageKind, parentId: string | null, title: string): Promise<string> {
    const { data, error } = await this.sb
      .from('pages')
      .insert({ kind, parent_id: parentId, title })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return data.id as string;
  }

  async rename(id: string, title: string): Promise<void> {
    const { error } = await this.sb.from('pages').update({ title }).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async move(id: string, parentId: string | null): Promise<void> {
    const { error } = await this.sb.from('pages').update({ parent_id: parentId }).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.sb.from('pages').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async save(id: string, title: string, body: string, expectedUpdatedAt: string): Promise<string> {
    const { data, error } = await this.sb
      .from('pages')
      .update({ title, body })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('updated_at');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new ConflictError(
        'Could not save: someone else changed this page after you opened it, or you no longer have permission to edit it.',
      );
    }
    // Record the [[links]] in the new text. They are an extra: a problem here never fails the save.
    const problem = await this.links.sync(id, body);
    if (problem) console.warn('Page links were not updated:', problem);
    return data[0].updated_at as string;
  }

  async setAllowEdit(id: string, allowEdit: boolean): Promise<void> {
    const { error } = await this.sb.from('pages').update({ allow_edit: allowEdit }).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async recordView(pageId: string): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    await this.sb
      .from('page_views')
      .upsert(
        { user_id: userId, page_id: pageId, viewed_at: new Date().toISOString() },
        { onConflict: 'user_id,page_id' },
      );
  }

  async isFavorite(pageId: string): Promise<boolean> {
    const { data } = await this.sb.from('page_favorites').select('page_id').eq('page_id', pageId).maybeSingle();
    return !!data;
  }

  async setFavorite(pageId: string, favorite: boolean): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) throw new Error('Not signed in');
    const { error } = favorite
      ? await this.sb.from('page_favorites').upsert({ user_id: userId, page_id: pageId }, { onConflict: 'user_id,page_id' })
      : await this.sb.from('page_favorites').delete().eq('page_id', pageId);
    if (error) throw new Error(error.message);
  }

  async setVisibility(id: string, visibility: Visibility): Promise<void> {
    const { error } = await this.sb.from('pages').update({ visibility }).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async listRevisions(pageId: string): Promise<Revision[]> {
    const { data, error } = await this.sb
      .from('page_revisions')
      .select('id, title, body, created_at, editor:profiles!editor_id(username)')
      .eq('page_id', pageId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    return ((data ?? []) as unknown as RawRevision[]).map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      created_at: r.created_at,
      editorName: r.editor?.username ?? 'unknown',
    }));
  }

  private toRow(r: RawRow): PageRow {
    return {
      id: r.id,
      parent_id: r.parent_id,
      kind: r.kind,
      title: r.title,
      allow_edit: r.allow_edit,
      visibility: r.visibility,
      author_id: r.author_id,
      authorName: r.author?.username ?? 'unknown',
      authorAvatar: r.author?.avatar_url ?? null,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  }
}
