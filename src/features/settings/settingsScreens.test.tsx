/**
 * The settings end to end: the real routes and real SQLite. The lock is in `lockScreens.test.tsx`.
 * Only the native pieces are replaced; here also the theme of the phone.
 */
import { act, screen, waitFor } from '@testing-library/react-native';

import type { Db } from '@/data/db';
import { getSettings } from '@/data/settings';

import { createStartedDb, setToday } from '../cycle/testing';
import { answer, openApp, press } from '../shared/testApp';
import { DARK, LIGHT } from '../ui/theme';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0 },
  getEnrolledLevelAsync: async () => 3,
}));

let mockPhone: 'light' | 'dark';
const mockListeners = new Set<() => void>();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const subscribe = (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  };
  const useColorScheme = () => useSyncExternalStore(subscribe, () => mockPhone);
  return { __esModule: true, default: useColorScheme };
});
const setPhone = (theme: 'light' | 'dark') =>
  act(async () => {
    mockPhone = theme;
    mockListeners.forEach((listener) => listener());
  });

beforeEach(async () => {
  setToday('2026-12-10');
  mockPhone = 'light';
  mockDb = await createStartedDb('2026-12-04');
});
afterEach(() => jest.useRealTimers());

const option = (name: string) => screen.findByRole('radio', { name });
const expectColors = (colors: typeof LIGHT) =>
  waitFor(() => expect(screen.getByText('Appearance')).toHaveStyle({ color: colors.text }));

describe('the theme', () => {
  it('US3: like my phone at first, and it changes with the phone', async () => {
    await openApp('/settings');
    expect(await option('Like my phone')).toBeChecked();
    await expectColors(LIGHT);
    await setPhone('dark');
    await expectColors(DARK);
    await setPhone('light');
    await expectColors(LIGHT);
  });

  it('US3: "Dark" is dark at once, whatever the phone says, and the next time too', async () => {
    await openApp('/settings');
    await press('Dark', 'radio');
    await expectColors(DARK);
    expect(await option('Dark')).toBeChecked();
    expect((await getSettings(mockDb)).theme).toBe('dark');
    await setPhone('dark');
    await setPhone('light');
    await expectColors(DARK);

    await screen.unmount();
    await openApp('/settings');
    expect(await option('Dark')).toBeChecked();
    await expectColors(DARK);

    await press('Like my phone', 'radio');
    await expectColors(LIGHT);
    expect((await getSettings(mockDb)).theme).toBe('auto');
  });

  it('FR-005: if it cannot be saved it says so, and the theme stays', async () => {
    await openApp('/settings');
    await option('Dark');
    const save = mockDb.runAsync;
    mockDb.runAsync = () => Promise.reject(new Error('disk full'));
    await press('Dark', 'radio');
    expect(await screen.findByText('The theme was not saved')).toBeTruthy();
    await answer('OK');
    expect(await option('Like my phone')).toBeChecked();
    await expectColors(LIGHT);

    mockDb.runAsync = save;
    expect((await getSettings(mockDb)).theme).toBe('auto');
    await press('Dark', 'radio');
    await expectColors(DARK);
  });
});

it('opens the opening balances over the settings, and comes back', async () => {
  await openApp('/settings');
  expect(await screen.findByText('What you had on 4 Dec 2026')).toBeTruthy();
  await press(/^Opening balances/);
  expect(await screen.findByLabelText('Account')).toBeTruthy();
  await press('Close');
  await waitFor(() => expect(screen.queryByLabelText('Account')).toBeNull());
  expect(screen).toHavePathname('/settings');
});
