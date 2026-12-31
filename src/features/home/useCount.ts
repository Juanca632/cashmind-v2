import { useEffect, useRef, useState } from 'react';

import { countFrame } from '@/domain/money';

import { MOTION } from '../ui/motion';
import { useReducedMotion } from '../ui/reducedMotion';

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
