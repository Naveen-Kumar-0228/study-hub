import { inject, Service } from '@angular/core';
import { Backlink, PageLinkEdge } from '../utils/interface';
import { LinkablePage, WikiLinkResolver, extractTargets, normalize } from '../utils/wikilinks';
import { SupabaseService } from './supabase.service';

interface RawBacklink {
  source: {
    id: string;
    title: string;
    updated_at: string;
    parent: { title: string } | null;
  };
}

/**
 * The links written in pages: [[Page Title]].
 * They are recorded in the `page_links` table every time a page is saved.
 * That table is also the edge list for a graph view:  nodes = pages,  edges = graphEdges().
 */
@Service()
export class LinkService {
  private readonly sb = inject(SupabaseService).client;

  /** Links written in a page. Empty if the page_links table doesn't exist yet. */
  async outgoing(pageId: string): Promise<PageLinkEdge[]> {
    const { data, error } = await this.sb
      .from('page_links')
      .select('id, source_id, target_id, target_text')
      .eq('source_id', pageId);
    if (error) return [];
    return (data ?? []) as PageLinkEdge[];
  }

  /** Link text (as typed, tidied) to page id, so a link keeps working after its page is renamed. */
  pinned(edges: readonly PageLinkEdge[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const e of edges) if (e.target_id) map.set(normalize(e.target_text), e.target_id);
    return map;
  }

  /** Pages that link to this page ("linked mentions"), most recently edited first. */
  async backlinks(pageId: string): Promise<Backlink[]> {
    const { data, error } = await this.sb
      .from('page_links')
      .select('source:pages!source_id!inner(id, title, updated_at, visibility, parent:pages!parent_id(title))')
      .eq('target_id', pageId)
      .eq('source.visibility', 'shared');
    if (error) return [];

    return ((data ?? []) as unknown as RawBacklink[])
      .map(({ source }) => ({
        pageId: source.id,
        title: source.title,
        folder: source.parent?.title ?? null,
        updated_at: source.updated_at,
      }))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  /**
   * Every link you are allowed to see, for a graph:
   * nodes are the pages, each edge goes from `source_id` to `target_id`
   * (a null target is a link to a page that doesn't exist yet).
   */
  async graphEdges(): Promise<PageLinkEdge[]> {
    const { data, error } = await this.sb.from('page_links').select('id, source_id, target_id, target_text');
    if (error) throw new Error(error.message);
    return (data ?? []) as PageLinkEdge[];
  }

  /**
   * Makes the recorded links match the [[links]] in `markdown`.
   * Called after a page is saved. Links are an extra, so this never throws:
   * it returns the problem (or null) and the save carries on.
   */
  async sync(pageId: string, markdown: string): Promise<string | null> {
    try {
      const [pagesResult, existingResult] = await Promise.all([
        this.sb
          .from('pages')
          .select('id, title, parent_id, kind, created_at, updated_at')
          .eq('visibility', 'shared'),
        this.sb.from('page_links').select('id, source_id, target_id, target_text').eq('source_id', pageId),
      ]);
      if (pagesResult.error) return pagesResult.error.message;
      if (existingResult.error) return existingResult.error.message; // e.g. schema_v6.sql not run yet

      const existing = (existingResult.data ?? []) as PageLinkEdge[];
      const resolver = new WikiLinkResolver((pagesResult.data ?? []) as LinkablePage[], this.pinned(existing));

      // What the text says now
      const wanted = new Map<string, { text: string; id: string | null }>();
      for (const text of extractTargets(markdown)) {
        const page = resolver.resolve(text);
        if (page?.id === pageId) continue; // a link to itself is not recorded
        wanted.set(normalize(text), { text, id: page?.id ?? null });
      }

      const have = new Map(existing.map((e) => [normalize(e.target_text), e]));
      const remove = existing.filter((e) => !wanted.has(normalize(e.target_text))).map((e) => e.id);
      const add = [...wanted]
        .filter(([key]) => !have.has(key))
        .map(([, w]) => ({ source_id: pageId, target_text: w.text, target_id: w.id }));
      const change = existing.filter((e) => {
        const w = wanted.get(normalize(e.target_text));
        return !!w && w.id !== e.target_id;
      });

      if (remove.length) {
        const { error } = await this.sb.from('page_links').delete().in('id', remove);
        if (error) return error.message;
      }
      if (add.length) {
        const { error } = await this.sb.from('page_links').insert(add);
        if (error) return error.message;
      }
      for (const e of change) {
        const { error } = await this.sb
          .from('page_links')
          .update({ target_id: wanted.get(normalize(e.target_text))!.id })
          .eq('id', e.id);
        if (error) return error.message;
      }
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not update links.';
    }
  }
}
