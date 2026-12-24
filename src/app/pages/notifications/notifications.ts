import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { NotificationsService } from '../../services/notifications.service';
import { LoadingShimmer } from '../../components/loading-shimmer/loading-shimmer';

@Component({
  imports: [DatePipe, RouterLink, HlmButtonImports, LoadingShimmer],
  selector: 'app-notifications',
  styleUrl: './notifications.css',
  templateUrl: './notifications.html',
})
export class Notifications {
  protected readonly svc = inject(NotificationsService);
  protected readonly onlyUnread = signal(false);
  protected readonly visible = computed(() =>
    this.onlyUnread() ? this.svc.items().filter((n) => !n.read) : this.svc.items(),
  );
}
