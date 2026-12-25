/** R25: how long I can be away without unlocking again. */
const AWAY_MS = 60_000;

/**
 * R25: whether the app locks when I come back. Both times are in milliseconds. If the clock of
 * the phone went back, the time away is not known, so it locks.
 */
export function shouldLock(leftAt: number, now: number): boolean {
  return now - leftAt > AWAY_MS || now < leftAt;
}
