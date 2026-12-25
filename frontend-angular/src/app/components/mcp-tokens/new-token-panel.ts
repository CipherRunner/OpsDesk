import { Component, input, output, signal } from '@angular/core';

/** Shows a token that has just been created. The value lives only as long as the page keeps it. */
@Component({
  selector: 'app-new-token-panel',
  styles: ':host { display: contents }',
  template: `
    <div class="panel form-panel token-panel">
      <h2>Token “{{ name() }}” created</h2>
      <p role="alert">
        <strong>Copy the token now. It will not be shown again.</strong> Anyone who has it can use
        the MCP server on your behalf, so do not share or commit it.
      </p>

      <label class="field">
        Token
        <input
          #tokenInput
          autocomplete="off"
          class="token-value"
          readonly
          type="text"
          [value]="token()"
          (focus)="tokenInput.select()"
        />
      </label>

      <div class="token-actions">
        <button class="primary-button" type="button" (click)="copy()">Copy token</button>
        <button class="pagination-button" type="button" (click)="done.emit()">
          I have saved it
        </button>
        <span aria-live="polite" class="helper-text">{{ copyMessage() }}</span>
      </div>
    </div>
  `,
})
export class NewTokenPanel {
  readonly name = input.required<string>();
  readonly token = input.required<string>();
  readonly done = output();

  protected readonly copyMessage = signal('');

  protected async copy(): Promise<void> {
    try {
      // Undefined outside a secure context (HTTPS or localhost), which also ends up in catch.
      await navigator.clipboard.writeText(this.token());
      this.copyMessage.set('Copied.');
    } catch {
      this.copyMessage.set('Could not copy. Select the token and copy it manually.');
    }
  }
}
