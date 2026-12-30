/**
 * The app lock and its setting end to end: the real routes and real SQLite. Only the native
 * pieces are replaced; here also the phone's unlock and the app going to the background.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
} from 'expo-local-authentication';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Keyboard,
  Platform,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';

import type { Db } from '@/data/db';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { getSettings, updateSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';

import { createStartedDb } from '../cycle/testing';
import { recordMovement } from '../movements/movementUseCases';
import { setAppLock } from '../settings/settingsUseCases';
import { answer as answerDialog, openApp, press } from '../shared/testApp';
import { confirm } from '../ui/Dialog';
import { showToast } from '../ui/Toast';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  authenticateAsync: jest.fn(),
  cancelAuthenticate: jest.fn(),
  getEnrolledLevelAsync: jest.fn(),
}));
const level = jest.mocked(getEnrolledLevelAsync);
const authenticate = jest.mocked(authenticateAsync);

type Result = Awaited<ReturnType<typeof authenticateAsync>>;
const PASSED: Result = { success: true };
const failed = (error: Extract<Result, { success: false }>['error']): Result => ({
  success: false,
  error,
});

/** The question of the phone that is open, waiting for its answer. */
let question: ((result: Result) => void) | null;
const answer = (result: Result) =>
  act(async () => {
    question!(result);
    question = null;
  });

const listeners = new Set<(state: AppStateStatus) => void>();
const appState = (state: AppStateStatus) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-08T12:00:00') });
  listeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.add(listener as (state: AppStateStatus) => void);
    return { remove: () => listeners.delete(listener as (state: AppStateStatus) => void) } as never;
  });
  question = null;
  jest.mocked(cancelAuthenticate).mockReset();
  level.mockReset().mockResolvedValue(3);
  authenticate
    .mockReset()
    .mockImplementation(() => new Promise<Result>((resolve) => (question = resolve)));
  mockDb = await createStartedDb();
  await recordMovement(mockDb, {
    kind: 'salary',
    amountCents: 70000,
    date: '2026-12-01',
    category: null,
    note: '',
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function open(initialUrl = '/') {
  await openApp(initialUrl);
  await act(async () => {});
}

async function leaveFor(ms: number) {
  await appState('background');
  jest.setSystemTime(Date.now() + ms);
  await appState('active');
}

/** Makes every save wait. Returns how to let them go on. */
async function holdSaves() {
  let release = () => {};
  void inTransaction(mockDb, () => new Promise<void>((resolve) => (release = resolve)));
  await act(async () => {});
  return () => act(async () => release());
}

const isCovered = () => screen.queryByTestId('lock-cover') !== null;
const isLocked = () => screen.queryByRole('button', { name: 'Unlock' }) !== null;

describe('with the lock on', () => {
  beforeEach(() => setAppLock(mockDb, true));

  it('US1, R25: opening the app asks, and shows nothing before', async () => {
    await open();
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/€/)).toBeNull();

    await answer(PASSED);
    expect(await screen.findByLabelText('Balance 700 €')).toBeTruthy();
    expect(isCovered()).toBe(false);
  });

  it('US1, R25: 30 s and exactly 60 s away ask for nothing', async () => {
    await open();
    await answer(PASSED);
    await leaveFor(30_000);
    expect(isCovered()).toBe(false);
    await leaveFor(60_000);
    expect(isCovered()).toBe(false);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('SC-001: it is covered as soon as I leave, before knowing for how long', async () => {
    await open();
    await answer(PASSED);
    await appState('background');
    expect(isCovered()).toBe(true);
    expect(isLocked()).toBe(false);
  });

  it('US1, FR-005: 2 min away locks, and then I am where I was with what I typed', async () => {
    await open();
    await answer(PASSED);
    await press('Add movement');
    await fireEvent.changeText(await screen.findByLabelText('Amount'), '12.50');

    await leaveFor(120_000);
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(2);

    await answer(PASSED);
    expect(isCovered()).toBe(false);
    expect(screen.getByLabelText('Amount').props.value).toBe('12.50');
  });

  it('US1: cancelling keeps it locked, and "Unlock" asks again', async () => {
    await open();
    await answer(failed('user_cancel'));
    expect(isLocked()).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(authenticate).toHaveBeenCalledTimes(1);

    await press('Unlock');
    expect(authenticate).toHaveBeenCalledTimes(2);
    await answer(PASSED);
    expect(isCovered()).toBe(false);
  });

  it('too many attempts: it says so, until the next try', async () => {
    await open();
    await answer(failed('lockout'));
    expect(screen.getByText('Too many attempts. Try again in a moment.')).toBeTruthy();
    expect(isLocked()).toBe(true);
    await press('Unlock');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('any other failure keeps it locked and says so', async () => {
    await open();
    await answer(failed('unknown'));
    expect(screen.getByText('It did not work. Please try again.')).toBeTruthy();
    expect(isLocked()).toBe(true);
  });

  it('tapping "Unlock" twice asks once', async () => {
    await open();
    await press('Unlock');
    await press('Unlock');
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('the PIN on another screen: passing it opens the app, whatever comes first', async () => {
    await open();
    await appState('background');
    jest.setSystemTime(Date.now() + 90_000);
    await answer(PASSED);
    await appState('active');
    expect(isCovered()).toBe(false);

    await leaveFor(120_000);
    await appState('background');
    jest.setSystemTime(Date.now() + 90_000);
    await appState('active');
    await answer(PASSED);
    expect(isCovered()).toBe(false);
    expect(authenticate).toHaveBeenCalledTimes(2);
  });

  it('the PIN on another screen: cancelling it does not ask again by itself', async () => {
    await open();
    await appState('background');
    jest.setSystemTime(Date.now() + 5_000);
    await answer(failed('user_cancel'));
    await appState('active');
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('the PIN on another screen: cancelling it after more than 60 s does not ask again', async () => {
    await open();
    await appState('background');
    jest.setSystemTime(Date.now() + 90_000);
    await answer(failed('user_cancel'));
    await appState('active');
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('the PIN on another screen: passing it while the app comes back asks only once', async () => {
    await open();
    await appState('background');
    jest.setSystemTime(Date.now() + 90_000);
    let phoneSays = (_level: number) => {};
    level.mockImplementation(() => new Promise((resolve) => (phoneSays = resolve)));
    await appState('active');
    await answer(PASSED);
    await act(async () => phoneSays(3));
    expect(isCovered()).toBe(false);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('leaving at the same moment that I pass is measured as any other absence', async () => {
    await open();
    await appState('background');
    await answer(PASSED);
    expect(isCovered()).toBe(true);
    jest.setSystemTime(Date.now() + 7_200_000);
    await appState('active');
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(2);
  });

  it('leaving before the question appears: it appears when I come back', async () => {
    let phoneSays = (_level: number) => {};
    level.mockImplementationOnce(() => new Promise((resolve) => (phoneSays = resolve)));
    await open();
    await appState('background');
    await act(async () => phoneSays(3));
    // Android would never answer a question asked now.
    expect(authenticate).not.toHaveBeenCalled();
    await appState('active');
    expect(isLocked()).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('a question that the phone never answers: "Unlock" starts another one', async () => {
    await open();
    await leaveFor(5_000);
    await act(async () => jest.advanceTimersByTime(2_000));
    expect(cancelAuthenticate).toHaveBeenCalledTimes(1);
    await press('Unlock');
    expect(authenticate).toHaveBeenCalledTimes(2);
    await answer(PASSED);
    expect(isCovered()).toBe(false);
  });

  it('an answered question is not dropped, nor the next one', async () => {
    await open();
    await appState('background');
    await appState('active');
    await answer(failed('user_cancel'));
    await press('Unlock');
    await act(async () => jest.advanceTimersByTime(2_000));
    expect(cancelAuthenticate).not.toHaveBeenCalled();
    await answer(PASSED);
    expect(isCovered()).toBe(false);
  });

  it('locking closes the keyboard, which iOS keeps above the cover', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await open();
    await answer(PASSED);
    dismiss.mockClear();
    await leaveFor(30_000);
    expect(dismiss).not.toHaveBeenCalled();
    await leaveFor(120_000);
    expect(dismiss).toHaveBeenCalled();
  });

  it('locked, leaving for a moment does not open it', async () => {
    await open();
    await answer(failed('user_cancel'));
    await leaveFor(10_000);
    expect(isLocked()).toBe(true);
  });

  it('the clock went back while I was away: it asks', async () => {
    await open();
    await answer(PASSED);
    await leaveFor(-3_600_000);
    expect(isLocked()).toBe(true);
  });

  it('US3, FR-006: without an unlock on the phone it opens, and keeps my choice', async () => {
    level.mockResolvedValue(0);
    await open();
    expect(await screen.findByLabelText('Balance 700 €')).toBeTruthy();
    await leaveFor(120_000);
    expect(isCovered()).toBe(false);
    expect(authenticate).not.toHaveBeenCalled();
    expect((await getSettings(mockDb)).appLock).toBe(true);

    level.mockResolvedValue(1);
    await leaveFor(120_000);
    expect(isLocked()).toBe(true);
  });

  it('an error of the phone does not open it', async () => {
    level.mockRejectedValue(new Error('no answer'));
    authenticate.mockRejectedValue(new Error('no answer'));
    await open();
    expect(isLocked()).toBe(true);
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('R5: a fixed cost that is due is recorded when I unlock, with its own date', async () => {
    await insertFixedExpense(mockDb, {
      name: 'Rent',
      amountCents: 5000,
      frequency: 'monthly',
      nextDate: '2026-12-05',
      paymentDay: 5,
      category: 'housing',
      active: true,
    });
    await open();
    await answer(PASSED);
    expect(await screen.findByLabelText('Balance 650 €')).toBeTruthy();
    expect(await listFixedPayments(mockDb)).toMatchObject([{ date: '2026-12-05' }]);
  });

  it('R5: a fixed cost that is due while it is locked is recorded behind the cover', async () => {
    await insertFixedExpense(mockDb, {
      name: 'Rent',
      amountCents: 5000,
      frequency: 'monthly',
      nextDate: '2026-12-10',
      paymentDay: 10,
      category: 'housing',
      active: true,
    });
    await open();
    await answer(PASSED);
    await leaveFor(3 * 24 * 60 * 60 * 1000);
    expect(isLocked()).toBe(true);
    expect(await listFixedPayments(mockDb)).toMatchObject([{ date: '2026-12-10' }]);
  });

  it('Android: the back button leaves the app', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => true);
    await open();
    // There from the first frame, below the window.
    expect(screen.getByTestId('lock-cover-behind')).toBeTruthy();
    await act(async () => screen.getByTestId('lock-cover').parent!.props.onRequestClose?.());
    expect(isLocked()).toBe(true);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});

describe('questions and messages under the cover', () => {
  beforeEach(() => setAppLock(mockDb, true));

  const ask = () =>
    confirm({ title: 'Delete the 12.50 € expense?', message: 'It is gone.', action: 'Delete' });

  it.each(['ios', 'android'] as const)(
    'R25: a question that is open is not shown until I unlock, and then it still works (%s)',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      await open();
      await answer(PASSED);
      const accepted = jest.fn();
      await act(async () => void ask().then(accepted));
      expect(screen.getByTestId('dialog')).toBeTruthy();

      // From the moment I leave, and not only when it asks.
      await appState('background');
      expect(isCovered()).toBe(true);
      expect(screen.queryByTestId('dialog')).toBeNull();
      jest.setSystemTime(Date.now() + 120_000);
      await appState('active');
      expect(isLocked()).toBe(true);
      expect(screen.queryByTestId('dialog')).toBeNull();
      expect(screen.queryByText(/12.50/)).toBeNull();

      await answer(PASSED);
      expect(screen.getByText('Delete the 12.50 € expense?')).toBeTruthy();
      expect(accepted).not.toHaveBeenCalled();
      await answerDialog('Delete');
      expect(accepted).toHaveBeenCalledWith(true);
      expect(screen.queryByTestId('dialog')).toBeNull();
    },
  );

  it('R25: a question asked while it is locked waits too', async () => {
    await open();
    await answer(PASSED);
    await leaveFor(120_000);
    await act(async () => void ask());
    expect(screen.queryByTestId('dialog')).toBeNull();
    await answer(PASSED);
    expect(screen.getByTestId('dialog')).toBeTruthy();
  });

  it('leaving a form that asks: it is still there, with what I typed', async () => {
    await open('/movements/new');
    await answer(PASSED);
    await fireEvent.changeText(await screen.findByLabelText('Amount'), '12.50');
    await press('Close');
    expect(await screen.findByText('Leave without saving?')).toBeTruthy();
    await leaveFor(120_000);
    expect(screen.queryByText('Leave without saving?')).toBeNull();
    await answer(PASSED);
    await answerDialog('Keep editing');
    expect(screen.getByLabelText('Amount').props.value).toBe('12.50');
  });

  it('R25: a message is neither seen nor read aloud under the cover', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await open();
    await answer(PASSED);
    await appState('background');
    await act(async () => showToast('You can spend 700 €.'));
    jest.setSystemTime(Date.now() + 120_000);
    await appState('active');
    expect(isLocked()).toBe(true);
    expect(screen.queryByText('You can spend 700 €.')).toBeNull();
    expect(announce).not.toHaveBeenCalled();

    await answer(PASSED);
    expect(await screen.findByText('You can spend 700 €.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('You can spend 700 €.');
  });
});

describe('with the lock off', () => {
  it('the first run never asks', async () => {
    await updateSettings(mockDb, { startDate: null, appLock: false, theme: 'auto' });
    await open();
    expect(await screen.findByRole('button', { name: 'Keep my data' })).toBeTruthy();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('US1, FR-008: it is off at first, and never asks', async () => {
    expect((await getSettings(mockDb)).appLock).toBe(false);
    await open();
    expect(await screen.findByLabelText('Balance 700 €')).toBeTruthy();
    await appState('background');
    expect(isCovered()).toBe(false);
    await leaveFor(600_000);
    expect(isCovered()).toBe(false);
    expect(authenticate).not.toHaveBeenCalled();
  });
});

describe('the setting', () => {
  const lockSwitch = () => screen.findByRole('switch', { name: 'Lock the app' });
  const toggle = async (on: boolean) => {
    await fireEvent(await lockSwitch(), 'valueChange', on);
    await act(async () => {});
  };

  it('US2: turning it on needs the unlock, and it works at once', async () => {
    await open();
    await press('Settings');
    expect((await lockSwitch()).props.value).toBe(false);

    await toggle(true);
    expect((await getSettings(mockDb)).appLock).toBe(false);
    await answer(PASSED);
    await act(async () => {});
    expect((await lockSwitch()).props.value).toBe(true);
    expect((await getSettings(mockDb)).appLock).toBe(true);
    expect(screen.getByText('The app lock is on.')).toBeTruthy();

    await leaveFor(120_000);
    expect(isLocked()).toBe(true);
  });

  it('US2: turning it off needs the unlock, and it never asks again', async () => {
    await setAppLock(mockDb, true);
    await open('/settings');
    await answer(PASSED);
    await toggle(false);
    expect((await getSettings(mockDb)).appLock).toBe(true);
    await answer(PASSED);
    await act(async () => {});
    expect((await lockSwitch()).props.value).toBe(false);
    expect((await getSettings(mockDb)).appLock).toBe(false);
    await leaveFor(120_000);
    expect(isCovered()).toBe(false);
  });

  it.each([true, false])('FR-009: cancelling changes nothing (from %s)', async (from) => {
    await setAppLock(mockDb, from);
    await open('/settings');
    if (from) await answer(PASSED);
    await toggle(!from);
    await answer(failed('user_cancel'));
    await act(async () => {});
    expect((await lockSwitch()).props.value).toBe(from);
    expect((await getSettings(mockDb)).appLock).toBe(from);
  });

  it('says why, when it is not a cancel', async () => {
    await open('/settings');
    await toggle(true);
    await answer(failed('lockout'));
    expect(await screen.findByText('Too many attempts. Try again in a moment.')).toBeTruthy();
    await toggle(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('turning it off and leaving at once does not leave the cover there', async () => {
    await setAppLock(mockDb, true);
    await open('/settings');
    await answer(PASSED);
    const release = await holdSaves();
    await toggle(false);
    await answer(PASSED);
    await appState('background');
    await release();
    jest.setSystemTime(Date.now() + 120_000);
    await appState('active');
    expect(isCovered()).toBe(false);
    expect((await getSettings(mockDb)).appLock).toBe(false);
  });

  it('turning it on and leaving at once already protects', async () => {
    await open('/settings');
    const release = await holdSaves();
    await toggle(true);
    await answer(PASSED);
    await appState('background');
    await release();
    expect(isCovered()).toBe(true);
    jest.setSystemTime(Date.now() + 120_000);
    await appState('active');
    expect(isLocked()).toBe(true);
  });

  it('cancelling a PIN on another screen hours later does not show my money', async () => {
    await setAppLock(mockDb, true);
    await open('/settings');
    await answer(PASSED);
    await toggle(false);
    await appState('background');
    jest.setSystemTime(Date.now() + 7_200_000);
    await answer(failed('user_cancel'));
    await appState('active');
    expect(isLocked()).toBe(true);
    // It does not ask by itself, or cancelling would never end.
    expect(authenticate).toHaveBeenCalledTimes(2);

    // The next time it does.
    await press('Unlock');
    await answer(PASSED);
    await leaveFor(120_000);
    expect(authenticate).toHaveBeenCalledTimes(4);
  });

  it('a question that the phone never answers does not block the screen', async () => {
    await open('/settings');
    await toggle(true);
    expect((await lockSwitch()).props.disabled).toBe(true);
    await leaveFor(5_000);
    await act(async () => jest.advanceTimersByTime(2_000));
    expect(cancelAuthenticate).toHaveBeenCalledTimes(1);
    expect((await lockSwitch()).props).toMatchObject({ value: false, disabled: false });
  });

  it('keeps the start date', async () => {
    const { startDate } = await getSettings(mockDb);
    await setAppLock(mockDb, true);
    expect(await getSettings(mockDb)).toEqual({ startDate, appLock: true, theme: 'auto' });
  });

  it('US3, FR-010: without an unlock on the phone it is off and disabled, until there is one', async () => {
    await setAppLock(mockDb, true);
    level.mockResolvedValue(0);
    await open('/settings');
    expect((await lockSwitch()).props).toMatchObject({ value: false, disabled: true });
    expect(screen.getByText('Set up a screen lock on your phone to use this.')).toBeTruthy();

    // I set one up in the settings of the phone and come back at once.
    await appState('background');
    level.mockResolvedValue(1);
    await appState('active');
    expect((await lockSwitch()).props).toMatchObject({ value: true, disabled: false });
  });
});
