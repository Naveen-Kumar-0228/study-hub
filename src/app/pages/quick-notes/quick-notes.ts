import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideFolderInput,
  lucideLock,
  lucideSearch,
  lucideTrash2,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { MarkdownEditor } from '../../components/markdown-editor/markdown-editor';
import { Notes } from '../../services/notes.service';
import { PageService } from '../../services/page.service';
import { relativeTime } from '../../shared/time';
import { QuickNote } from '../../utils/interface';

@Component({
  imports: [NgIcon, MarkdownEditor, RouterLink, HlmAlertDialogImports],
  selector: 'app-quick-notes',
  styleUrl: './quick-notes.css',
  templateUrl: './quick-notes.html',
  providers: [provideIcons({ lucideLock, lucideSearch, lucideTrash2, lucideFolderInput })],
})
export class QuickNotes implements OnInit {
  protected notesService = inject(Notes);
  private readonly pages = inject(PageService);

  readonly title = signal('');
  readonly body = signal('');
  protected readonly quickNotes = signal<QuickNote[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly movingId = signal<string | null>(null);

  private readonly moveDialog = viewChild(HlmAlertDialog);

  async ngOnInit() {
    await this.loadNotes();
  }

  protected async loadNotes() {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      this.quickNotes.set(await this.notesService.quickNotes());
    } catch (error) {
      this.loadError.set(true);
      toast.error('Failed to load quick notes', { position: 'top-right' });
      console.error(error);
    } finally {
      this.loading.set(false);
    }
  }

  protected ago(iso: string): string {
    return iso ? relativeTime(iso) : '';
  }

  protected async createNote() {
    if (this.loading() || this.saving() || this.deletingId()) return;

    const title = this.title();
    const body = this.body();
    if (!title || !body) {
      toast.error('Title and body are required', { position: 'top-right' });
      return;
    }
    this.saving.set(true);
    try {
      await this.notesService.createQuickNote(title, body).then((res) => {
        this.quickNotes.update((notes) => [{ id: res.id, title: res.title, at: new Date().toISOString() }, ...notes]);
      });
      this.title.set('');
      this.body.set('');
      toast.success('Quick note created successfully', { position: 'top-right' });
    } catch (error) {
      toast.error('Failed to create quick note', { position: 'top-right' });
      console.error(error);
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteNote(id: string) {
    if (this.loading() || this.saving() || this.deletingId()) return;

    this.deletingId.set(id);
    try {
      await this.notesService.deleteQuickNote(id);
      this.quickNotes.update((notes) => notes.filter((note) => note.id !== id));
      toast.success('Quick note deleted successfully', { position: 'top-right' });
    } catch (error) {
      toast.error('Failed to delete quick note', { position: 'top-right' });
      console.error(error);
    } finally {
      this.deletingId.set(null);
    }
  }

  protected async moveToShared(): Promise<void> {
    const id = this.movingId();
    if (!id) return;
    this.moveDialog()?.close();
    this.movingId.set(null);
    try {
      await this.pages.setVisibility(id, 'shared');
      this.quickNotes.update((notes) => notes.filter((note) => note.id !== id));
    } catch (e) {
      toast.error('Failed to share the note', { position: 'top-right' });
    }
  }
}
