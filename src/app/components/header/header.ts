import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LayoutService } from '../../services/layout.service';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePanelLeft, lucideSquarePen, lucideUsers } from '@ng-icons/lucide';
import { NotificationBell } from '../notification-bell/notification-bell';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { PageActionService } from '../../services/page-action.service';

@Component({
  imports: [NgIcon, NotificationBell, HlmTooltipImports],
  selector: 'app-header',
  styleUrl: './header.css',
  templateUrl: './header.html',
  providers: [provideIcons({ lucidePanelLeft, lucideSquarePen, lucideUsers })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class Header {
  protected readonly layout = inject(LayoutService);
  protected readonly actions = inject(PageActionService);
  private readonly router = inject(Router);

  /** The title of the page being shown, taken from the route's data. */
  protected readonly pageTitle = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.currentTitle()),
      startWith(this.currentTitle()),
    ),
    { initialValue: '' },
  );

  protected newPage(): void {
    void this.router.navigateByUrl('/library');
  }

  private currentTitle(): string {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return (route.data['title'] as string | undefined) ?? '';
  }
}
