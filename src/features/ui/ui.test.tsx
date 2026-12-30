/** The pieces that every screen shares, seen in the real app: the tabs and the sheets. */
import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Db } from '@/data/db';
import * as pockets from '@/data/pockets';

import { createStartedDb, setToday } from '../cycle/testing';
import { recordMovement } from '../movements/movementUseCases';
import { saveSavingsPercent } from '../plan/planUseCases';
import { answer, openApp, press, type } from '../shared/testApp';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));

beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createStartedDb();
  await saveSavingsPercent(mockDb, 20);
  await recordMovement(mockDb, {
    kind: 'salary',
    amountCents: 200000,
    date: '2026-12-10',
    category: null,
    note: null,
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const selectedTab = () => screen.findByRole('tab', { selected: true });

describe('the bar at the bottom', () => {
  it.each(['Movements', 'Pockets', 'Plan', 'Home'])(
    'SC-001: %s opens with one tap, and adding a movement goes back to it',
    async (name) => {
      await openApp();
      await press(name, 'tab');
      expect((await selectedTab()).props.accessibilityLabel).toBe(name);
      await press('Add movement');
      await type('Amount', '10');
      await press('Leisure', 'radio');
      await press('Save');

      expect(await screen.findByText('Expense saved. You can spend 1,590 €.')).toBeTruthy();
      expect(screen.queryByLabelText('Amount')).toBeNull();
      expect((await selectedTab()).props.accessibilityLabel).toBe(name);
    },
  );
});

describe('closing a form', () => {
  it('two quick taps close only the form', async () => {
    const app = await openApp('/settings');
    await press(/Opening balances/);
    const close = await screen.findByRole('button', { name: 'Close' });
    await act(async () => {
      fireEvent.press(close);
      fireEvent.press(close);
    });
    expect(app.getPathname()).toBe('/settings');
  });

  it('two quick taps ask only once, and I can still leave later', async () => {
    const app = await openApp('/pockets');
    await press('New pocket');
    await type('Name', 'Japan');
    const close = await screen.findByRole('button', { name: 'Close' });
    await act(async () => {
      fireEvent.press(close);
      fireEvent.press(close);
    });
    await answer('Keep editing');
    expect(screen.queryByTestId('dialog')).toBeNull();
    await press('Close');
    await answer('Leave');
    expect(app.getPathname()).toBe('/pockets');
  });
});

it('a change that is saved never says the opposite if the screen cannot be read again', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await openApp();
  await screen.findByRole('button', { name: 'Done for this cycle' });
  jest.spyOn(pockets, 'listPockets').mockRejectedValue(new Error('cannot read'));
  await press('Done for this cycle');
  expect(await screen.findByText('Something is not working')).toBeTruthy();
  expect(screen.queryByText('It was not saved')).toBeNull();
});
