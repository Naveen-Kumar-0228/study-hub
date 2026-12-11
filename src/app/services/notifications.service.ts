import { computed, inject, Service, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { RealtimeChannel } from '@supabase/supabase-js';

export interface AppNotification {
  id: string;
  note_id: string;
  revision_id: string;
  read: boolean;
  created_at: string;
  actorName: string;
  noteTitle: string;
}

interface RawNotification {
  id: string;
  note_id: string;
  revision_id: string;
  read: boolean;
  created_at: string;
  actor: { username: string } | null;
  note: { title: string } | null;
}

@Service()
export class NotificationsService {
  private readonly sb = inject(SupabaseService).client;
  private channel: RealtimeChannel | null = null;

  readonly items = signal<AppNotification[]>([]);
  readonly loading = signal(false);
  readonly unreadCount = computed(() => this.items().filter((n) => !n.read).length);

  async start(userId: string): Promise<void> {
    this.stop();
    await this.refresh();

    this.channel = this.sb
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${userId}`,
        },
        () => void this.refresh(),
      )
      .subscribe();
  }

  stop(): void {
    if (this.channel) {
      void this.sb.removeChannel(this.channel);
      this.channel = null;
    }
    this.items.set([]);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    const { data, error } = await this.sb
      .from('notifications')
      .select(
        'id, note_id, revision_id, read, created_at, actor:profiles!actor_id(username), note:notes!note_id(title)',
      )
      .order('created_at', { ascending: false })
      .limit(50);
    this.loading.set(false);
    if (error) return;

    this.items.set(
      ((data ?? []) as unknown as RawNotification[]).map((n) => ({
        id: n.id,
        note_id: n.note_id,
        revision_id: n.revision_id,
        read: n.read,
        created_at: n.created_at,
        actorName: n.actor?.username ?? 'Someone',
        noteTitle: n.note?.title ?? 'a note',
      })),
    );
  }

  async markRead(id: string): Promise<void> {
    this.items.update((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const { error } = await this.sb.from('notifications').update({ read: true }).eq('id', id);
    if (error) await this.refresh();
  }

  async markAllRead(): Promise<void> {
    this.items.update((list) => list.map((n) => ({ ...n, read: true })));
    const { error } = await this.sb.from('notifications').update({ read: true }).eq('read', false);
    if (error) await this.refresh();
  }
}
