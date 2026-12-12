import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { AvatarSize, AvatarVariant } from '../../utils/interface';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';

const SIZES: Record<AvatarSize, string> = {
  xs: 'size-5 font-label text-label-sm',
  sm: 'size-6 font-label text-label-sm',
  md: 'size-9 font-label text-label-md',
  xl: 'size-16 font-headline text-headline-md',
};

const VARIANTS: Record<AvatarVariant, string> = {
  primary: 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary',
  container:
    'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container',
  secondary:
    'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container',
};

@Component({
  imports: [HlmAvatarImports],
  selector: 'app-avatar',
  styleUrl: './avatar.css',
  templateUrl: './avatar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
})
export class Avatar {
   readonly name = input('');
  readonly src = input<string | null | undefined>(null);
  readonly size = input<AvatarSize>('md');
  readonly variant = input<AvatarVariant>('container');
 
  /** Starts over whenever the picture changes, so a new upload is tried again. */
  protected readonly failed = linkedSignal<string | null | undefined, boolean>({
    source: this.src,
    computation: () => false,
  });
 
  protected readonly sizeClass = computed(() => SIZES[this.size()]);
  protected readonly variantClass = computed(() => VARIANTS[this.variant()]);
  protected readonly initials = computed(() => this.name().trim().slice(0, 2).toUpperCase() || '?');
}
