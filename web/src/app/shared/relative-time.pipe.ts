import { Pipe, PipeTransform } from '@angular/core';

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** "5 minutes ago" style times; pass `now` in tests for stable output. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  private readonly fmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  transform(value: string | Date | null | undefined, now: number = Date.now()): string {
    if (!value) return 'never';
    const diff = new Date(value).getTime() - now;
    for (const [unit, ms] of UNITS) {
      if (Math.abs(diff) >= ms) return this.fmt.format(Math.round(diff / ms), unit);
    }
    return 'just now';
  }
}
