import { computed, inject, Service, signal } from '@angular/core';
import { Member, Workspace } from '../utils/interface';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { WORKSPACE_NAME } from '../utils/constant';

@Service()
export class WorkspaceService {
  private readonly sb = inject(SupabaseService).client;
  private readonly auth = inject(AuthService);

  readonly workspace = signal<Workspace | null>(null);
  readonly members = signal<Member[]>([]);

  readonly name = computed(() => this.workspace()?.name ?? WORKSPACE_NAME);

  readonly isOwner = computed(() => {
    const w = this.workspace();
    return !!w && w.owner_id === this.auth.user()?.id;
  });

  /**
   * Whether this person may create, edit and delete content.
   * Fails open when the workspace row doesn't exist yet (schema_v3.sql not run),
   * so nobody is locked out by a missing migration.
   */
  readonly canWrite = computed(() => {
    const w = this.workspace();
    return !w || w.allow_member_edit || this.isOwner();
  });

  async load(): Promise<void> {
    const { data, error } = await this.sb
      .from('workspace')
      .select('name, description, owner_id, allow_member_edit')
      .maybeSingle();
    if (!error && data) this.workspace.set(data as Workspace);
  }

  async loadMembers(): Promise<void> {
    const { data } = await this.sb
      .from('profiles')
      .select('id, username, email, avatar_url')
      .order('created_at', { ascending: true });
    this.members.set((data ?? []) as Member[]);
  }

  async update(changes: {
    name?: string;
    description?: string;
  }): Promise<{ error: string | null }> {
    const { error } = await this.sb
      .from('workspace')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', true);
    if (error) return { error: error.message };
    this.workspace.update((w) => (w ? { ...w, ...changes } : w));
    return { error: null };
  }

  async setAllowMemberEdit(allow: boolean): Promise<{ error: string | null }> {
    const { error } = await this.sb
      .from('workspace')
      .update({ allow_member_edit: allow })
      .eq('id', true);
    if (error) return { error: error.message };
    this.workspace.update((w) => (w ? { ...w, allow_member_edit: allow } : w));
    return { error: null };
  }
}
