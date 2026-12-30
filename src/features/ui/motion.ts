/** How the app moves: opening is smooth, closing is quick (see `docs/design.md`). */
import { useCallback, useEffect, useRef } from 'react';
import { Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReducedMotion } from './reducedMotion';

/** In ms. */
export const MOTION = {
  sheetIn: 280,
  sheetOut: 200,
  dialogIn: 180,
  dialogOut: 120,
  toastIn: 220,
  toastOut: 200,
  press: 120,
  count: 450,
  heroColor: 300,
  shake: 260,
};

export const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
export const EASE_IN = Easing.bezier(0.4, 0, 1, 1);

/**
 * From 0 (closed) to 1 (open). It opens by itself; `close` calls back when it has ended. With the
 * phone's animations removed, both happen at once.
 */
export function useOpening(
  openMs: number,
  closeMs: number,
): { progress: SharedValue<number>; close: (done: () => void) => void } {
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!still) progress.set(withTiming(1, { duration: openMs, easing: EASE_OUT }));
    return () => clearTimeout(timer.current);
  }, [progress, openMs, still]);

  const close = useCallback(
    (done: () => void) => {
      if (still) return done();
      progress.set(withTiming(0, { duration: closeMs, easing: EASE_IN }));
      // A timer and not the end of the animation, which never comes if the phone interrupts it.
      timer.current = setTimeout(done, closeMs);
    },
    [progress, closeMs, still],
  );

  return { progress, close };
}
