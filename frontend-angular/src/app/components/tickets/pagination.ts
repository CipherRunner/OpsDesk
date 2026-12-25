import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  // The host element must not take part in the page's grid, or an empty one would add a gap.
  styles: ':host { display: contents }',
  template: `
    @if (totalPages() > 1) {
      <nav class="pagination" aria-label="Pagination">
        <button
          class="pagination-button"
          type="button"
          [disabled]="page() <= 0"
          (click)="pageChange.emit(page() - 1)"
        >
          Previous
        </button>

        <span class="helper-text">
          Page {{ page() + 1 }} of {{ totalPages() }} · {{ totalElements() }} tickets
        </span>

        <button
          class="pagination-button"
          type="button"
          [disabled]="page() >= totalPages() - 1"
          (click)="pageChange.emit(page() + 1)"
        >
          Next
        </button>
      </nav>
    }
  `,
})
export class Pagination {
  /** Zero-based page index, as the API counts. */
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalElements = input.required<number>();
  readonly pageChange = output<number>();
}
