import { Pipe, type PipeTransform } from '@angular/core';

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Uses the browser's locale; Angular's own DatePipe would need locale data to be registered. */
@Pipe({ name: 'dateTime' })
export class DateTimePipe implements PipeTransform {
  transform(isoValue: string): string {
    return dateTimeFormatter.format(new Date(isoValue));
  }
}
