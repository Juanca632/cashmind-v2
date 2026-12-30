import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useDb } from '@/data/useDb';

import { StartDate } from '../shared/startDate';
import { today } from '../shared/today';
import { notify } from '../ui/Dialog';
import { payDueFixedCosts } from './cycleUseCases';

/**
 * Changes each time automatic payments are recorded, and on a new day (the pace depends on the
 * date), so that the open screen loads again.
 */
const PaymentRuns = createContext(0);

export const usePaymentRuns = () => use(PaymentRuns);

function msUntilTomorrow(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/**
 * R5, R17: records the fixed costs that are due when the app opens (before showing anything),
 * when I come back to it, and at midnight if it stays open. During the setup it records nothing.
 */
export function AutomaticPayments({ children }: { children: ReactNode }) {
  const db = useDb();
  const isSetUp = use(StartDate) !== null;
  const [ready, setReady] = useState(false);
  const [runs, setRuns] = useState(0);

  useEffect(() => {
    if (!isSetUp) return;
    let active = true;
    let midnight: ReturnType<typeof setTimeout>;
    let lastDay = today();

    async function pay() {
      const day = today();
      let changed = day !== lastDay;
      lastDay = day;
      try {
        const recorded = await payDueFixedCosts(db, day);
        if (recorded > 0) changed = true;
      } catch {
        // Nothing was saved, and the next run tries again: the app is still usable.
        if (active) {
          notify(
            'Your fixed costs could not be updated',
            'Nothing was changed. The app will try again the next time you open it.',
          );
        }
      }
      if (!active) return;
      if (changed) setRuns((n) => n + 1);
      setReady(true);
    }

    function waitForMidnight() {
      clearTimeout(midnight);
      midnight = setTimeout(() => {
        void pay();
        waitForMidnight();
      }, msUntilTomorrow());
    }

    void pay();
    waitForMidnight();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void pay();
      // Android pauses timers while the app is in the background.
      waitForMidnight();
    });
    return () => {
      active = false;
      clearTimeout(midnight);
      subscription.remove();
    };
  }, [db, isSetUp]);

  if (isSetUp && !ready) return null;
  return <PaymentRuns value={runs}>{children}</PaymentRuns>;
}
