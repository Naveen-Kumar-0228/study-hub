import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-loading-shimmer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './loading-shimmer.css',
  template: `
    <div role="status" aria-live="polite">
      <span class="sr-only">{{ label() }}</span>
      @switch (variant()) {
        @case ('table') {
          <div aria-hidden="true" class="shimmer-table overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container">
            <div class="hidden grid-cols-12 gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-low px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant sm:grid">
              <span class="col-span-6">Name</span>
              <span class="col-span-2">Author</span>
              <span class="col-span-3">Last modified</span>
              <span class="col-span-1 text-right">Actions</span>
            </div>
            <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              @for (row of [1, 2, 3, 4, 5]; track row) {
                <div class="grid grid-cols-[1fr_auto] items-center gap-x-gutter-sm gap-y-2 px-gutter-lg py-gutter-md sm:grid-cols-12 sm:gap-gutter-md">
                  <div class="flex items-center gap-gutter-sm sm:col-span-6">
                    <div class="shimmer size-4 shrink-0 rounded"></div>
                    <div class="shimmer h-4 w-2/3 rounded"></div>
                  </div>
                  <div class="hidden sm:col-span-2 sm:block"><div class="shimmer size-8 rounded-full"></div></div>
                  <div class="col-start-1 row-start-2 sm:col-span-3 sm:row-start-auto"><div class="shimmer h-3 w-24 max-w-full rounded"></div></div>
                  <div class="col-start-2 row-span-2 row-start-1 flex justify-end sm:col-span-1 sm:row-span-1 sm:row-start-auto"><div class="shimmer size-7 rounded"></div></div>
                </div>
              }
            </div>
          </div>
        }
        @case ('page-grid') {
          <div aria-hidden="true" class="shimmer-page-grid grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-3">
            @for (card of [1, 2, 3, 4, 5, 6]; track card) {
              <div class="flex flex-col gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container">
                <div class="flex justify-between"><div class="shimmer size-5 rounded"></div><div class="shimmer size-7 rounded"></div></div>
                <div class="shimmer h-5 w-3/4 rounded"></div>
                <div class="shimmer h-3 w-1/2 rounded"></div>
              </div>
            }
          </div>
        }
        @case ('reader') {
          <div aria-hidden="true" class="shimmer-reader">
            <div class="flex h-12 items-center justify-between border-b border-light-outline-variant px-3 dark:border-dark-outline-variant sm:px-gutter-lg">
              <div class="shimmer h-4 w-32 rounded"></div>
              <div class="flex items-center gap-2"><div class="shimmer size-8 rounded"></div><div class="shimmer h-8 w-16 rounded"></div><div class="shimmer size-8 rounded"></div></div>
            </div>
            <div class="mx-auto w-full max-w-3xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
              <div class="shimmer h-10 w-3/4 rounded"></div>
              <div class="mt-gutter-md flex items-center gap-gutter-md"><div class="shimmer size-8 rounded-full"></div><div class="shimmer h-4 w-28 rounded"></div><div class="shimmer hidden h-4 w-24 rounded sm:block"></div></div>
              <div class="mt-gutter-xl flex flex-col gap-gutter-sm sm:mt-section">
                <div class="shimmer h-6 w-2/5 rounded"></div>
                @for (line of [1, 2, 3, 4]; track line) {
                  <div class="shimmer h-4 rounded" [class.w-3/4]="line === 4"></div>
                }
                <div class="shimmer mt-gutter-lg h-6 w-1/3 rounded"></div>
                <div class="shimmer h-4 w-full rounded"></div>
                <div class="shimmer h-4 w-4/5 rounded"></div>
              </div>
            </div>
          </div>
        }
        @case ('editor') {
          <div aria-hidden="true" class="shimmer-editor">
            <div class="flex h-12 items-center justify-between border-b border-light-outline-variant px-3 dark:border-dark-outline-variant sm:px-gutter-lg">
              <div class="flex items-center gap-gutter-sm"><div class="shimmer h-8 w-20 rounded"></div><div class="shimmer h-4 w-16 rounded"></div></div>
              <div class="flex items-center gap-2"><div class="shimmer hidden h-8 w-40 rounded lg:block"></div><div class="shimmer h-8 w-16 rounded"></div><div class="shimmer size-8 rounded"></div></div>
            </div>
            <div class="mx-auto flex flex-col gap-gutter-lg px-4 py-5 sm:px-gutter-xl sm:py-section">
              <div class="shimmer h-4 w-32 rounded"></div>
              <div class="shimmer h-10 w-3/5 rounded"></div>
              <div class="flex gap-gutter-md"><div class="shimmer h-8 w-32 rounded"></div><div class="shimmer h-8 w-40 rounded"></div></div>
              <div class="overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container">
                <div class="flex gap-2 border-b border-light-outline-variant p-gutter-sm dark:border-dark-outline-variant">
                  @for (tool of [1, 2, 3, 4, 5, 6]; track tool) { <div class="shimmer size-8 rounded"></div> }
                </div>
                <div class="grid" [class.lg:grid-cols-2]="showPreview()">
                  <div class="min-h-72 space-y-gutter-sm p-gutter-lg">
                    <div class="shimmer h-5 w-1/2 rounded"></div><div class="shimmer h-4 w-full rounded"></div><div class="shimmer h-4 w-4/5 rounded"></div>
                  </div>
                  @if (showPreview()) {
                    <div class="shimmer-preview hidden min-h-72 space-y-gutter-sm border-l border-light-outline-variant p-gutter-lg dark:border-dark-outline-variant lg:block">
                      <div class="shimmer h-6 w-2/3 rounded"></div><div class="shimmer h-4 w-full rounded"></div><div class="shimmer h-4 w-3/4 rounded"></div>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>
        }
        @case ('reader-context') {
          <div aria-hidden="true" class="shimmer-reader-context flex flex-col gap-gutter-md">
            <div class="grid grid-cols-4 gap-1 rounded border border-light-outline-variant p-gutter-xs dark:border-dark-outline-variant">
              @for (tab of [1, 2, 3, 4]; track tab) { <div class="shimmer h-7 rounded"></div> }
            </div>
            @for (section of [1, 2]; track section) {
              <div class="flex flex-col gap-gutter-sm">
                <div class="shimmer h-4 w-1/2 rounded"></div>
                <div class="flex flex-col gap-gutter-sm rounded-lg border border-light-outline-variant p-gutter-md dark:border-dark-outline-variant">
                  <div class="shimmer h-4 w-full rounded"></div><div class="shimmer h-4 w-3/4 rounded"></div>
                </div>
              </div>
            }
          </div>
        }
        @case ('revision-list') {
          <div aria-hidden="true" class="shimmer-revision-list flex flex-col gap-gutter-sm">
            <div class="flex justify-between"><div class="shimmer h-4 w-20 rounded"></div><div class="shimmer h-4 w-12 rounded"></div></div>
            @for (row of [1, 2, 3]; track row) {
              <div class="flex flex-col gap-2 rounded-lg border border-light-outline-variant p-gutter-md dark:border-dark-outline-variant">
                <div class="shimmer h-4 w-2/3 rounded"></div><div class="shimmer h-3 w-1/2 rounded"></div>
              </div>
            }
          </div>
        }
        @case ('cards') {
          <div aria-hidden="true" class="grid grid-cols-1 gap-gutter-md md:grid-cols-3">
            @for (card of [1, 2, 3]; track card) {
              <div class="flex flex-col gap-gutter-md rounded-lg border border-light-outline-variant p-gutter-lg dark:border-dark-outline-variant">
                <div class="shimmer h-5 w-3/4 rounded"></div>
                <div class="shimmer h-4 w-full rounded"></div>
                <div class="shimmer h-4 w-1/2 rounded"></div>
              </div>
            }
          </div>
        }
        @default {
          <div aria-hidden="true" class="flex flex-col gap-gutter-md">
            @for (row of [1, 2, 3]; track row) {
              <div class="flex flex-col gap-gutter-sm">
                <div class="shimmer h-4 w-3/4 rounded"></div>
                <div class="shimmer h-3 w-1/2 rounded"></div>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class LoadingShimmer {
  readonly label = input('Loading...');
  readonly variant = input<'rows' | 'cards' | 'table' | 'page-grid' | 'reader' | 'editor' | 'reader-context' | 'revision-list'>('rows');
  readonly showPreview = input(true);
}
