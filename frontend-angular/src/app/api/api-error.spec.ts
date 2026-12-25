import { HttpErrorResponse } from '@angular/common/http';
import { getApiErrorMessage } from './api-error';

describe('getApiErrorMessage', () => {
  it.each([
    ['field error', 400, { message: 'Invalid', fieldErrors: [{ field: 'title', message: 'too long' }] }, 'title: too long'],
    ['API message', 404, { message: 'Ticket not found' }, 'Ticket not found'],
    ['body that is not from the API', 502, '<html>', 'Request failed with status code 502'],
    ['unreachable server', 0, new ProgressEvent('error'), 'Network Error'],
  ])('describes a %s', (_name, status, error, expected) => {
    expect(getApiErrorMessage(new HttpErrorResponse({ status, error }), 'Fallback')).toBe(expected);
  });

  it('uses the fallback for anything unknown', () => {
    expect(getApiErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});
