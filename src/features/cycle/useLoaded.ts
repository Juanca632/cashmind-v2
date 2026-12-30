import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Db } from '@/data/db';
import { useDb } from '@/data/useDb';

import { usePaymentRuns } from './AutomaticPayments';

/**
 * The data of a screen: `null` until it loads. Loads again every time the screen is shown, for
 * example when a form closes, after automatic payments and on a new day. `load` must be a stable function.
 */
export function useLoaded<T>(load: (db: Db) => Promise<T>): {
  data: T | null;
  /** `null` if it cannot be read: the screen shows the error. What was saved before is saved. */
  reload: () => Promise<T | null>;
} {
  const db = useDb();
  const runs = usePaymentRuns();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      load(db).then(
        (loaded) => active && setData(loaded),
        (e: unknown) => active && setError(e),
      );
      return () => {
        active = false;
      };
      // `runs` is not read: a new value means that there are new payments or a new day.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, load, runs]),
  );

  async function reload(): Promise<T | null> {
    try {
      const loaded = await load(db);
      setData(loaded);
      return loaded;
    } catch (e) {
      // Not thrown: the form that called would say that nothing was saved.
      setError(e);
      return null;
    }
  }

  // Shown by the error screen of Expo Router.
  if (error) throw error;
  return { data, reload };
}
