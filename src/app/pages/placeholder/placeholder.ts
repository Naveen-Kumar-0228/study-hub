import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

@Component({
  imports: [],
  selector: 'app-placeholder',
  styleUrl: './placeholder.css',
  templateUrl: './placeholder.html',
})
export class Placeholder {
  protected readonly data = toSignal(inject(ActivatedRoute).data, {
    initialValue: {} as Record<string, string>,
  });
}
