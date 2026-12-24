import { router } from 'expo-router';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { getSettings } from '@/data/settings';
import { useDb } from '@/data/useDb';
import type { IsoDate } from '@/domain/types';

import { StartDate } from '../shared/startDate';

const Begin = createContext<(startDate: IsoDate) => void>(() => {});
const JustSetUp = createContext<{ current: boolean }>({ current: false });

/** Tells the app that the setup is saved: it opens the other screens. */
export const useBegin = () => use(Begin);

/**
 * FR-006: after the setup comes the plan. The first screen opens it, once: opened from here, the
 * plan would be alone, and going back would close the app instead of ending at home.
 */
export function useOpenPlanAfterSetup(): void {
  const justSetUpRef = use(JustSetUp);
  useEffect(() => {
    if (!justSetUpRef.current) return;
    justSetUpRef.current = false;
    router.navigate('/plan');
  }, [justSetUpRef]);
}

/** Reads the start date before showing anything, so that `_layout` can choose the first screen. */
export function StartProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [startDate, setStartDate] = useState<IsoDate | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);
  const justSetUp = useRef(false);

  useEffect(() => {
    let active = true;
    getSettings(db).then(
      (settings) => active && setStartDate(settings.startDate),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db]);

  function begin(date: IsoDate) {
    justSetUp.current = true;
    setStartDate(date);
  }

  // Shown by the error screen of Expo Router.
  if (error) throw error;
  if (startDate === 'loading') return null;
  return (
    <StartDate value={startDate}>
      <JustSetUp value={justSetUp}>
        <Begin value={begin}>{children}</Begin>
      </JustSetUp>
    </StartDate>
  );
}
