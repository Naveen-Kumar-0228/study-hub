import { inject, Service } from '@angular/core';
import { SupabaseService } from './supabase.service';

export class ConflictError extends Error {}

export interface Note {
  id: string;
  resource_id: string | null;
  title: string;
  body: string;
  allow_edit: boolean;
  author_id: string;
  updated_at: string;
  authorName: string;
  editorName: string | null;
  resourceTitle: string | null;
}

export interface NoteSummary {
  id: string;
  title: string;
  allow_edit: boolean;
  updated_at: string;
  authorName: string;
}

export interface Revision {
  id: string;
  title: string;
  body: string;
  created_at: string;
  editorName: string;
}

interface RawNote {
  id: string;
  resource_id: string | null;
  title: string;
  body: string;
  allow_edit: boolean;
  author_id: string;
  updated_at: string;
  author: { username: string } | null;
  editor: { username: string } | null;
  resource: { title: string } | null;
}

interface RawSummary {
  id: string;
  title: string;
  allow_edit: boolean;
  updated_at: string;
  author: { username: string } | null;
}

interface RawRevision {
  id: string;
  title: string;
  body: string;
  created_at: string;
  editor: { username: string } | null;
}

// The "!column" parts tell SupabaseService which relationship to follow
const NOTE_SELECT = `
  id, resource_id, title, body, allow_edit, author_id, updated_at,
  author:profiles!author_id(username),
  editor:profiles!last_edited_by(username),
  resource:resources!resource_id(title)
`;

@Service()
export class Notes {
  private readonly supabase = inject(SupabaseService).client;

  async listForResource(resourceId: string): Promise<NoteSummary[]> {
    const { data, error } = await this.supabase
      .from('notes')
      .select('id, title, allow_edit, updated_at, author:profiles!author_id(username)')
      .eq('resource_id', resourceId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);

    return ((data ?? []) as unknown as RawSummary[]).map((n) => ({
      id: n.id,
      title: n.title,
      allow_edit: n.allow_edit,
      updated_at: n.updated_at,
      authorName: n.author?.username ?? 'unknown',
    }));
  }

  async get(id: string): Promise<Note | null> {
    const { data, error } = await this.supabase
      .from('notes')
      .select(NOTE_SELECT)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;

    const n = data as unknown as RawNote;
    return {
      id: n.id,
      resource_id: n.resource_id,
      title: n.title,
      body: n.body,
      allow_edit: n.allow_edit,
      author_id: n.author_id,
      updated_at: n.updated_at,
      authorName: n.author?.username ?? 'unknown',
      editorName: n.editor?.username ?? null,
      resourceTitle: n.resource?.title ?? null,
    };
  }

  async create(resourceId: string, title: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('notes')
      .insert({ resource_id: resourceId, title, body: '' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return data.id as string;
  }

  /**
   * Saves title and body. Only succeeds if the note is unchanged since you loaded it
   * (compared by updated_at), so two people can't silently overwrite each other.
   * Returns the new updated_at.
   */
  async save(id: string, title: string, body: string, expectedUpdatedAt: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('notes')
      .update({ title, body })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('updated_at');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new ConflictError(
        'Could not save: someone else changed this note after you opened it, or you no longer have permission to edit it.',
      );
    }
    return data[0].updated_at as string;
  }

  async setAllowEdit(id: string, allowEdit: boolean): Promise<void> {
    const { error } = await this.supabase.from('notes').update({ allow_edit: allowEdit }).eq('id', id);
    if (error) throw new Error(error.message);
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.supabase.from('notes').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  /** Newest first. */
  async listRevisions(noteId: string): Promise<Revision[]> {
    const { data, error } = await this.supabase
      .from('note_revisions')
      .select('id, title, body, created_at, editor:profiles!editor_id(username)')
      .eq('note_id', noteId)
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
}
