import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';

import { useDb } from '@/data/useDb';

import { StartDate } from '../shared/startDate';
import { today } from '../shared/today';
import { payDueFixedCosts } from './cycleUseCases';

/** Changes each time automatic payments are recorded, so that the open screen loads again. */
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

    async function pay() {
      try {
        const recorded = await payDueFixedCosts(db, today());
        if (active && recorded > 0) setRuns((n) => n + 1);
      } catch {
        // Nothing was saved, and the next run tries again: the app is still usable.
        if (active) {
          Alert.alert(
            'Your fixed costs could not be updated',
            'Nothing was changed. The app will try again the next time you open it.',
          );
        }
      }
      if (active) setReady(true);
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
