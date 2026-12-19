import { formatDate, toIsoDate, toLocalDate } from './today';

describe('dates in the phone time zone', () => {
  it('just after midnight is already the new day', () => {
    expect(toIsoDate(new Date(2026, 6, 15, 0, 5))).toBe('2026-07-15');
  });

  it('just before midnight is still the same day', () => {
    expect(toIsoDate(new Date(2026, 6, 15, 23, 55))).toBe('2026-07-15');
  });

  it('every day of a year survives the round trip', () => {
    for (let i = 0; i < 366; i++) {
      const iso = toIsoDate(new Date(2028, 0, 1 + i, 12));
      expect(toIsoDate(toLocalDate(iso))).toBe(iso);
    }
  });

  it('formats a date for reading', () => {
    expect(formatDate('2026-12-05')).toBe('5 Dec 2026');
  });
});
