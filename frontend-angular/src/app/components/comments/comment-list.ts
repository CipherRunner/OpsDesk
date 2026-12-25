import { Component, input } from '@angular/core';
import type { TicketComment } from '../../api/tickets-api';
import { DateTimePipe } from '../../domain/date-time.pipe';

@Component({
  selector: 'app-comment-list',
  imports: [DateTimePipe],
  styles: ':host { display: contents }',
  template: `
    @if (comments().length === 0) {
      <div class="empty-state compact">
        <h2>No comments yet</h2>
        <p>Add the first update for this ticket.</p>
      </div>
    } @else {
      <ul class="comment-list">
        @for (comment of comments(); track comment.id) {
          <li class="comment-item">
            <div class="comment-meta">
              <strong>{{ comment.authorUsername }}</strong>
              <span>{{ comment.createdAt | dateTime }}</span>
            </div>
            <p>{{ comment.content }}</p>
          </li>
        }
      </ul>
    }
  `,
})
export class CommentList {
  readonly comments = input.required<TicketComment[]>();
}
