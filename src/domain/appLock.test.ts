/**
 * @jest-environment node
 */
import { shouldLock } from './appLock';

describe('R25: whether the app locks when I come back', () => {
  const LEFT = Date.UTC(2026, 11, 25, 12);
  it.each([
    ['30 s away: nothing', 30_000, false],
    ['exactly 60 s: nothing', 60_000, false],
    ['a moment more than 60 s: it locks', 60_001, true],
    ['2 min: it locks', 120_000, true],
    ['at once: nothing', 0, false],
    ['the clock went back: it locks', -1, true],
  ])('%s', (_name, away, locks) => {
    expect(shouldLock(LEFT, LEFT + away)).toBe(locks);
  });
});
