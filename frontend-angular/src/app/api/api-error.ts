import { HttpErrorResponse } from '@angular/common/http';

type ApiErrorBody = {
  message?: string;
  error?: string;
  fieldErrors?: { field: string; message: string }[];
};

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return 'message' in value || 'error' in value || 'fieldErrors' in value;
}

/** Text for the user: the API's own message if there is one, otherwise a short technical reason. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Network Error';
    }

    if (!isApiErrorBody(error.error)) {
      return `Request failed with status code ${error.status}`;
    }

    const fieldMessage = error.error.fieldErrors?.[0];

    if (fieldMessage) {
      return `${fieldMessage.field}: ${fieldMessage.message}`;
    }

    return error.error.message ?? error.error.error ?? fallback;
  }

  return error instanceof Error ? error.message : fallback;
}
