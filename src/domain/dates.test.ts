/**
 * @jest-environment node
 */
import { addDays, addOneMonth, daysBetween, isInCycle } from './dates';

describe('addOneMonth', () => {
  it('keeps the day of the month', () => {
    expect(addOneMonth('2026-11-25')).toBe('2026-12-25');
  });
  it('crosses the year', () => {
    expect(addOneMonth('2026-12-20')).toBe('2027-01-20');
  });
  it('clamps to the last day of a shorter month', () => {
    expect(addOneMonth('2027-01-31')).toBe('2027-02-28');
    expect(addOneMonth('2028-01-31')).toBe('2028-02-29');
    expect(addOneMonth('2026-03-31')).toBe('2026-04-30');
  });
});

describe('addDays', () => {
  it('crosses months and years, and goes back with a negative count', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-11-25', 0)).toBe('2026-11-25');
  });
});

describe('daysBetween', () => {
  it('counts whole days, 0 for the same day', () => {
    expect(daysBetween('2026-11-25', '2026-11-25')).toBe(0);
    expect(daysBetween('2026-11-25', '2026-12-25')).toBe(30);
    expect(daysBetween('2026-12-25', '2026-11-25')).toBe(-30);
  });
  it('is not shifted by a daylight saving change', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });
});

describe('isInCycle (R2)', () => {
  const closed = { start: '2026-11-25', nextStart: '2026-12-20' };
  it('R2: salary on 25 Nov, next on 20 Dec → the cycle runs from 25 Nov to 19 Dec', () => {
    expect(isInCycle('2026-11-24', closed)).toBe(false);
    expect(isInCycle('2026-11-25', closed)).toBe(true);
    expect(isInCycle('2026-12-19', closed)).toBe(true);
    expect(isInCycle('2026-12-20', closed)).toBe(false);
  });
  it('an open cycle has no end', () => {
    expect(isInCycle('2027-06-01', { start: '2026-11-25', nextStart: null })).toBe(true);
  });
});
