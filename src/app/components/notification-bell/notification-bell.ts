import { ChangeDetectionStrategy, Component, computed, ElementRef, HostListener, inject, signal } from '@angular/core';
import { NotificationsService } from '../../services/notifications.service';
import { DatePipe, NgClass } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell } from '@ng-icons/lucide';
import { LoadingShimmer } from '../loading-shimmer/loading-shimmer';

@Component({
  imports: [DatePipe, NgClass, RouterLink, NgIcon, LoadingShimmer],
  selector: 'app-notification-bell',
  styleUrl: './notification-bell.css',
  templateUrl: './notification-bell.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideIcons({ lucideBell })],
  host: { class: 'relative inline-flex' },
})
export class NotificationBell {
  protected readonly notifications = inject(NotificationsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);
  protected readonly recent = computed(() => this.notifications.items().slice(0, 5));
  protected readonly unreadLabel = computed(() => {
    const n = this.notifications.unreadCount();
    return n > 9 ? '9+' : String(n);
  });

  protected openNotification(id: string): void {
    void this.notifications.markRead(id);
    this.open.set(false);
  }

  // Close on outside click or Escape
  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}
