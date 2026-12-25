import { Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { CreateMcpTokenRequest, McpTokenScope } from '../../api/mcp-tokens-api';
import { notBlank } from '../../domain/validators';

@Component({
  selector: 'app-mcp-token-form',
  imports: [ReactiveFormsModule],
  styles: ':host { display: contents }',
  templateUrl: './mcp-token-form.html',
})
export class McpTokenForm implements OnInit {
  readonly defaultExpirationDays = input.required<number>();
  readonly maxExpirationDays = input.required<number>();
  readonly writeEnabled = input.required<boolean>();
  readonly error = input('');
  readonly isSubmitting = input(false);
  readonly tokenSubmit = output<CreateMcpTokenRequest>();

  protected readonly validationError = signal('');
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', notBlank],
    scope: 'READ' as McpTokenScope,
    // The min and max attributes in the template add their own validators.
    days: [0, [Validators.required, Validators.pattern(/^\d+$/)]],
  });

  ngOnInit(): void {
    this.form.controls.days.setValue(this.defaultExpirationDays());
  }

  protected submit(): void {
    const { name, days } = this.form.controls;

    if (name.invalid) {
      this.validationError.set('Token name is required.');
      return;
    }

    if (days.invalid) {
      this.validationError.set(`Expiration must be 1 to ${this.maxExpirationDays()} days.`);
      return;
    }

    this.validationError.set('');
    this.tokenSubmit.emit({
      name: name.value.trim(),
      scope: this.form.controls.scope.value,
      expiresInDays: days.value,
    });
  }
}
