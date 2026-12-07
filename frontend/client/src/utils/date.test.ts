import { describe, expect, it } from 'vitest';
import {
  dateInputValueToIso,
  daysCovered,
  formatDate,
  formatDateRangeText,
  isoToDateInputValue,
  latestRecordDate,
  recordDateError,
} from './date';

describe('date utilities', () => {
  it('formats an ISO date for display', () => {
    expect(formatDate('2026-10-13T00:00:00.000Z')).toBe('Oct 13, 2026');
  });

  it('extracts a date input value from an ISO timestamp', () => {
    expect(isoToDateInputValue('2026-10-13T19:45:00.000Z')).toBe('2026-10-13');
  });

  it('converts a date input value to UTC midnight', () => {
    expect(dateInputValueToIso('2026-10-13')).toBe('2026-10-13T00:00:00.000Z');
  });

  it('returns null for invalid date input values', () => {
    expect(dateInputValueToIso('not-a-date')).toBeNull();
    expect(dateInputValueToIso('2026-02-30')).toBeNull();
  });

  it('turns a server period [start, end) into the days it covers', () => {
    expect(daysCovered('2026-09-01T00:00:00Z', '2026-12-01T00:00:00Z')).toEqual({
      from: '2026-09-01',
      to: '2026-11-30',
    });
    expect(daysCovered('2026-10-05T00:00:00Z', '2026-10-06T00:00:00Z')).toEqual({
      from: '2026-10-05',
      to: '2026-10-05',
    });
  });

  it('writes a period as compactly as the format allows', () => {
    expect(formatDateRangeText('2026-09-01', '2026-11-30')).toBe('Sep 1 – Nov 30, 2026');
    expect(formatDateRangeText('2025-12-01', '2026-11-20')).toBe('Dec 1, 2025 – Nov 20, 2026');
    expect(formatDateRangeText('2026-10-05', '2026-10-05')).toBe('Oct 5, 2026');
    expect(formatDateRangeText('2026-09-01', '2026-11-30', 'iso')).toBe('2026-09-01 – 2026-11-30');
    expect(formatDateRangeText('2026-09-01', '2026-11-30', 'dmy')).toBe('01/09/2026 – 30/11/2026');
  });

  it('allows sale and expense dates up to a year from today (UTC)', () => {
    const now = new Date('2026-12-07T20:00:00Z');
    expect(latestRecordDate(now)).toBe('2027-12-07');
    expect(latestRecordDate(new Date('2028-02-29T12:00:00Z'))).toBe('2029-02-28');
    expect(recordDateError('2027-12-07', now)).toBeNull();
    expect(recordDateError('2026-01-01', now)).toBeNull();
    expect(recordDateError('2027-12-08', now)).toBe('Pick a date no more than a year from today');
    expect(recordDateError('', now)).toBe('Pick a date');
    expect(recordDateError('2026-02-30', now)).toBe('Pick a date');
  });
});
