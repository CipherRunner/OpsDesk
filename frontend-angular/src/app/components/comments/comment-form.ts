import { Component, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { notBlank } from '../../domain/validators';

@Component({
  selector: 'app-comment-form',
  imports: [ReactiveFormsModule],
  styles: ':host { display: contents }',
  template: `
    <form class="comment-form" [formGroup]="form" (ngSubmit)="submit()">
      <label class="field">
        Add comment
        <textarea formControlName="content" maxlength="2000" rows="4"></textarea>
      </label>

      @if (validationError()) {
        <p class="form-error">{{ validationError() }}</p>
      }
      @if (error()) {
        <p class="form-error">{{ error() }}</p>
      }

      <button class="primary-button comment-button" [disabled]="isSubmitting()">
        {{ isSubmitting() ? 'Adding...' : 'Add comment' }}
      </button>
    </form>
  `,
})
export class CommentForm {
  readonly error = input('');
  readonly isSubmitting = input(false);
  readonly commentSubmit = output<string>();

  protected readonly validationError = signal('');
  protected readonly form = new FormGroup({
    content: new FormControl('', { nonNullable: true, validators: notBlank }),
  });

  /** For the parent, once the comment is saved; after a failure the text stays in the form. */
  reset(): void {
    this.form.reset();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.validationError.set('Comment content is required.');
      return;
    }

    this.validationError.set('');
    this.commentSubmit.emit(this.form.getRawValue().content.trim());
  }
}
