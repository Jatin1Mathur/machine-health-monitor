import { TestBed } from '@angular/core/testing';
import { RelativeTimePipe } from './relative-time.pipe';
import { StatusChip } from './status-chip';

describe('RelativeTimePipe', () => {
  const pipe = new RelativeTimePipe();
  const now = Date.parse('2026-12-11T12:00:00Z');

  it.each([
    [null, 'never'],
    ['2026-12-11T11:59:40Z', 'just now'],
    ['2026-12-11T11:55:00Z', '5 minutes ago'],
    ['2026-12-11T09:00:00Z', '3 hours ago'],
    ['2026-12-10T12:00:00Z', 'yesterday'],
  ])('%s -> %s', (value, expected) => {
    expect(pipe.transform(value, now)).toBe(expected);
  });
});

describe('StatusChip', () => {
  it.each([
    ['ok', 'OK'],
    ['warning', 'Warning'],
    ['critical', 'Critical'],
    ['unknown', 'No data'],
  ])('shows %s as text, not colour only', async (status, text) => {
    const fixture = TestBed.createComponent(StatusChip);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain(text);
    expect(el.querySelector('.chip')?.classList).toContain(status);
  });
});
