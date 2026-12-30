import { useEffect, useRef, useState } from 'react';

import { MOTION } from '../ui/motion';
import { useReducedMotion } from '../ui/reducedMotion';

/**
 * What to draw at `progress` (from 0 to 1) of a count, slower at its end. In whole euros, so that
 * the cents do not flicker; the last one is the exact amount.
 */
export function countFrame(fromCents: number, toCents: number, progress: number): number {
  if (progress >= 1) return toCents;
  const eased = 1 - (1 - progress) ** 3;
  return Math.round((fromCents + (toCents - fromCents) * eased) / 100) * 100;
}

/**
 * An amount that counts to its new value when it changes. The first one is there at once, and all of
 * them with the phone's animations removed. Only for drawing: screen readers need the real amount.
 */
export function useCount(cents: number): number {
  const still = useReducedMotion();
  const [shown, setShown] = useState(cents);
  // A count that is interrupted by another one goes on from what is on the screen.
  const onScreen = useRef(cents);

  useEffect(() => {
    const from = onScreen.current;
    if (still || from === cents) return;
    const start = Date.now();
    let frame = requestAnimationFrame(function step() {
      const progress = (Date.now() - start) / MOTION.count;
      onScreen.current = countFrame(from, cents, progress);
      setShown(onScreen.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [cents, still]);

  return still ? cents : shown;
}
