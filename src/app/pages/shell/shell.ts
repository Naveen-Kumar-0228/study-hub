import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { LayoutService } from '../../services/layout.service';
import { NotificationsService } from '../../services/notifications.service';
import { Header } from '../../components/header/header';
import { Sidebar } from '../../components/sidebar/sidebar';
import { WorkspaceService } from '../../services/workspace.service';
import { ContextualPanel } from '../../components/contextual-panel/contextual-panel';

@Component({
  imports: [RouterOutlet, Sidebar, Header, ContextualPanel],
  selector: 'app-shell',
  styleUrl: './shell.css',
  templateUrl: './shell.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationsService);
  protected readonly layout = inject(LayoutService);
  private readonly workspace = inject(WorkspaceService);

  ngOnInit(): void {
    const userId = this.auth.user()?.id;
    if (userId) void this.notifications.start(userId);
    void this.layout.loadMemberCount();
    void this.workspace.load();
  }

  ngOnDestroy(): void {
    this.notifications.stop();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === '\\') {
      event.preventDefault();
      this.layout.toggleSidebar();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.layout.closeMobile();
  }
}
