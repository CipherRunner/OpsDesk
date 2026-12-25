import { Validators } from '@angular/forms';

/** At least one character that is not white space. */
export const notBlank = [Validators.required, Validators.pattern(/\S/)];
