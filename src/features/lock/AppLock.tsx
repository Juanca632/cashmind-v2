import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Keyboard } from 'react-native';

import { getSettings } from '@/data/settings';
import { useDb } from '@/data/useDb';
import { shouldLock } from '@/domain/appLock';

import { setAppLock } from '../settings/settingsUseCases';
import { Covered } from '../ui/covered';
import { LockCover } from './LockCover';
import {
  askForUnlock,
  dropQuestion,
  hasPhoneUnlock,
  UNLOCK_PROBLEMS,
  type UnlockAnswer,
} from './phoneUnlock';

interface Lock {
  enabled: boolean;
  /** Asks for the phone's unlock, and changes the setting only if the answer is `passed`. */
  change: (on: boolean) => Promise<UnlockAnswer>;
}

const LockContext = createContext<Lock>({ enabled: false, change: async () => 'failed' });

export const useAppLock = () => use(LockContext);

/** `covered`: I am away, and it is not known yet for how long. */
type Phase = 'open' | 'covered' | 'locked';

/** The phone answers before I am back, or at once. After this time, it never will. */
const UNANSWERED_MS = 2_000;

/**
 * R25: asks for the phone's unlock when the app opens and when I come back after more than 60 s.
 * The first time, nothing behind it exists until I unlock. After that, the screens stay under the
 * cover, with what I had typed.
 */
export function AppLock({ children }: { children: ReactNode }) {
  const db = useDb();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>('locked');
  const [hasOpened, setHasOpened] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** The same as `enabled`, for what happens between two renders. */
  const isOn = useRef(false);
  /** Since when I am away, in ms. `null` while I am here. */
  const awaySince = useRef<number | null>(null);
  /** The question that is open. Only one at a time: the phone refuses a second one. */
  const question = useRef<{ giveUp: () => void } | null>(null);
  /** I left before the phone could ask, so it asks when I come back. */
  const pending = useRef(false);
  /** I did not pass a question while I was away: it does not ask again by itself. */
  const refused = useRef(false);

  const open = useCallback(() => {
    setProblem(null);
    setHasOpened(true);
    // I may have left at the same moment.
    setPhase(isOn.current && awaySince.current !== null ? 'covered' : 'open');
  }, []);

  /** Asks, unless there is already a question. */
  const ask = useCallback(async (): Promise<UnlockAnswer> => {
    if (question.current) return 'cancelled';
    const gaveUp = new Promise<UnlockAnswer>((resolve) => {
      question.current = { giveUp: () => resolve('cancelled') };
    });

    let answer: UnlockAnswer = 'no_unlock';
    if (await hasPhoneUnlock()) {
      // Android never answers a question that is asked while the app is away.
      pending.current = awaySince.current !== null;
      answer = pending.current ? 'cancelled' : await Promise.race([askForUnlock(), gaveUp]);
    }
    question.current = null;
    if (answer === 'passed') {
      // The PIN can be another screen. The time there is not an absence: it starts now.
      if (awaySince.current !== null) awaySince.current = Date.now();
      open();
    } else if (answer !== 'no_unlock') {
      refused.current = awaySince.current !== null;
    }
    return answer;
  }, [open]);

  /** For the locked screen. A phone without an unlock must not shut me out. */
  const unlock = useCallback(async () => {
    setProblem(null);
    const answer = await ask();
    if (answer === 'no_unlock') open();
    else setProblem(UNLOCK_PROBLEMS[answer] ?? null);
  }, [ask, open]);

  // Always, also with the lock off: I can leave while it is being turned on.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        awaySince.current = Date.now();
        refused.current = false;
        // Now and not when I come back, so that my money is not seen meanwhile.
        if (isOn.current) setPhase((now) => (now === 'open' ? 'covered' : now));
      } else if (state === 'active' && awaySince.current !== null) {
        const lock = isOn.current && shouldLock(awaySince.current, Date.now());
        awaySince.current = null;
        if (lock) setPhase('locked');
        else setPhase((now) => (now === 'covered' ? 'open' : now));
        const old = question.current;
        if (old) {
          setTimeout(() => {
            if (question.current !== old) return;
            old.giveUp();
            void dropQuestion();
          }, UNANSWERED_MS);
        }
        if ((lock && !refused.current) || pending.current) {
          pending.current = false;
          void unlock();
        }
      }
    });
    return () => subscription.remove();
  }, [unlock]);

  useEffect(() => {
    let active = true;
    getSettings(db).then(
      ({ appLock }) => {
        if (!active) return;
        isOn.current = appLock;
        setEnabled(appLock);
        if (appLock) void unlock();
        else open();
      },
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, open, unlock]);

  // iOS keeps the keyboard above the cover, and it would still write in the form behind.
  useEffect(() => {
    if (phase === 'locked') Keyboard.dismiss();
  }, [phase]);

  const change = useCallback(
    async (on: boolean) => {
      const answer = await ask();
      // From the settings, it does not ask by itself later.
      pending.current = false;
      if (answer !== 'passed') return answer;
      await setAppLock(db, on);
      isOn.current = on;
      setEnabled(on);
      // I left while it was being saved.
      if (awaySince.current !== null) setPhase('covered');
      return answer;
    },
    [ask, db],
  );

  // Shown by the error screen of Expo Router.
  if (error) throw error;
  if (enabled === null) return null;
  return (
    <LockContext value={{ enabled, change }}>
      <Covered value={phase !== 'open'}>{hasOpened ? children : null}</Covered>
      {phase === 'open' ? null : (
        <LockCover locked={phase === 'locked'} problem={problem} onUnlock={() => void unlock()} />
      )}
    </LockContext>
  );
}
