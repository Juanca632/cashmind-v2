/**
 * The savings screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and Android's alert.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, type AlertButton } from 'react-native';

import RootLayout from '@/app/_layout';
import Index from '@/app/index';
import EditMovement from '@/app/movements/[id]';
import AllMovements from '@/app/movements/index';
import NewMovement from '@/app/movements/new';
import RenamePocket from '@/app/savings/[id]/edit';
import PocketRoute from '@/app/savings/[id]/index';
import NewMove from '@/app/savings/[id]/move';
import SavingsRoute from '@/app/savings/index';
import NewPocket from '@/app/savings/new';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { setToday } from '../cycle/testing';
import { recordMovement } from '../movements/movementUseCases';
import { saveSavingsPercent } from '../plan/planUseCases';
import { closeSavingsPocket, createPocket, recordMove } from './savingsUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));

const alert = jest.spyOn(Alert, 'alert');

beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createMigratedDb();
  alert.mockReset();
  await saveSavingsPercent(mockDb, 20);
  await record('salary', 200000);
});
afterEach(() => jest.useRealTimers());

const record = (
  kind: 'salary' | 'expense',
  amountCents: number,
  fromPocketId?: number,
  date = '2026-12-10',
) =>
  recordMovement(mockDb, {
    kind,
    amountCents,
    date,
    category: kind === 'expense' ? 'transport' : null,
    note: null,
    fromPocketId,
  });

/** A pocket that already holds money. Returns its id. */
async function seedPocket(name: string, amountCents: number): Promise<number> {
  await createPocket(mockDb, name);
  const pocketId = (await listPockets(mockDb)).at(-1)!.id;
  const move = { pocketId, direction: 'in', date: '2026-12-10', note: null } as const;
  if (amountCents > 0) await recordMove(mockDb, { ...move, amountCents });
  return pocketId;
}

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      'movements/index': AllMovements,
      'movements/new': NewMovement,
      'movements/[id]': EditMovement,
      'savings/index': SavingsRoute,
      'savings/new': NewPocket,
      'savings/[id]/index': PocketRoute,
      'savings/[id]/edit': RenamePocket,
      'savings/[id]/move': NewMove,
    },
    { initialUrl },
  );

const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);

/** Presses a button of the last alert. */
async function answer(text: string) {
  await waitFor(() => expect(alert).toHaveBeenCalled());
  const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)!.onPress!());
}

describe('saving', () => {
  it('US1: from the first screen, creates a pocket and moves money to it', async () => {
    await open();
    await press('Savings');
    expect(await screen.findByText(/No pockets yet/)).toBeTruthy();
    await press('New pocket');
    await press('Save');
    expect(await screen.findByText('Enter a name.')).toBeTruthy();
    await type('Name', 'Livret A');
    await press('Save');

    await press(/Livret A/);
    await press('Move money in');
    expect(await screen.findByText('Free balance: 2,000 €')).toBeTruthy();
    await type('Amount', '250');
    await press('Save');

    expect(await screen.findByText('Moved in')).toBeTruthy();
    expect(screen.getByText('250 €')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText('Still to save: 150 €')).toBeTruthy();
    expect(screen.getByText('Saved this cycle: 250 € of 400 €')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText('Moved to Livret A')).toBeTruthy();
    expect(screen.getByText('150 € still to save this cycle')).toBeTruthy();
  });

  it('FR-007: says how much is free, and keeps what I typed', async () => {
    const id = await seedPocket('Livret A', 0);
    await open(`/savings/${id}/move?direction=in`);
    await type('Amount', '2500');
    await press('Save');

    expect(
      await screen.findByText('You can move up to 2,000 € from your free balance.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('2500');
    expect(await listMovements(mockDb)).toHaveLength(1);
  });

  it('renames a pocket, but not to the name of another one', async () => {
    await seedPocket('Travel', 0);
    const id = await seedPocket('Livret A', 0);
    await open(`/savings/${id}`);
    await press('Rename');
    await type('Name', 'travel');
    await press('Save');
    expect(await screen.findByText(/already have an open pocket/)).toBeTruthy();
    await type('Name', 'Japan');
    await press('Save');

    expect(await screen.findByText('Japan')).toBeTruthy();
  });
});

describe('taking out and correcting', () => {
  it('US2: refuses more than the pocket holds, and then takes money out', async () => {
    const id = await seedPocket('Livret A', 10000);
    await open(`/savings/${id}`);
    await press('Take money out');
    await type('Amount', '150');
    await press('Save');
    expect(await screen.findByText('You can take up to 100 € from Livret A.')).toBeTruthy();
    await type('Amount', '40');
    await press('Save');

    expect(await screen.findByText('Taken out')).toBeTruthy();
    expect(screen.getByText('60 €')).toBeTruthy();
  });

  it('D3: says why a move that is already spent cannot be lowered or deleted', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    await open(`/savings/${id}`);
    await press(/Moved in/);
    await type('Amount', '400');
    await press('Save');
    const reason = 'Travel would be 50 € short: that money is already used.';
    expect(await screen.findByText(reason)).toBeTruthy();

    await press('Delete');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('This move cannot be deleted');
    expect(await listMovements(mockDb)).toHaveLength(3);
  });

  it('deleting a move says what it does to the free balance, and goes back to the pocket', async () => {
    const id = await seedPocket('Travel', 60000);
    await open('/savings');
    await act(async () => router.navigate(`/savings/${id}`));
    await press(/Moved in/);
    await press('Delete');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe(
      'This change modifies your free balance by +600 €. This cannot be undone.',
    );
    await answer('Delete');

    expect(await screen.findByText('No movements yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move money in' })).toBeTruthy();
  });

  it('a correction says the most I can use, not what the place holds now', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    await open(`/savings/${id}`);
    await press(/Expense · Transport/);
    await type('Amount', '650');
    await press('Save');
    // Travel holds 150 €, but this expense can go up to 600 €.
    expect(await screen.findByText('You can take up to 600 € from Travel.')).toBeTruthy();

    await act(async () => router.back());
    await press(/Moved in/);
    await type('Amount', '2500');
    await press('Save');
    const limit = 'You can move up to 2,000 € from your free balance.';
    expect(await screen.findByText(limit)).toBeTruthy();
  });

  it('R27: a move of a previous cycle asks before it is saved', async () => {
    const id = await seedPocket('Travel', 60000);
    setToday('2026-12-12');
    await record('salary', 200000, undefined, '2026-12-12');
    await open(`/savings/${id}`);
    await press(/Moved in/);
    await type('Amount', '500');
    await press('Save');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0][1]).toBe(
      'This change modifies your free balance by +100 €. Continue?',
    );
    await answer('Cancel');
    expect((await listMovements(mockDb)).map((m) => m.amountCents)).toContain(60000);

    await press('Save');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await answer('Continue');
    expect(await screen.findByText('+500 €')).toBeTruthy();
  });

  it('keeps the note, and the list says where the money was taken from', async () => {
    const id = await seedPocket('Livret A', 10000);
    await open();
    await act(async () => router.navigate(`/savings/${id}/move?direction=out`));
    await type('Amount', '40');
    await type('Note', ' New tyres ');
    await press('Save');
    expect(await screen.findByText('New tyres')).toBeTruthy();
    await act(async () => router.dismissTo('/'));

    expect(await screen.findByText('Taken from Livret A')).toBeTruthy();
    expect(screen.getByText('New tyres')).toBeTruthy();
  });

  it('editing a move that is the first screen ends in the list', async () => {
    await seedPocket('Travel', 60000);
    const move = (await listMovements(mockDb)).find((m) => m.kind === 'transfer')!;
    await open(`/movements/${move.id}`);
    await type('Amount', '500');
    await press('Save');

    expect(await screen.findByText('Moved to Travel')).toBeTruthy();
    expect(screen.getByText('500 €')).toBeTruthy();
  });
});

describe('paying from a pocket', () => {
  it('US3: the flight comes out of Travel, and the list says so', async () => {
    await seedPocket('Travel', 60000);
    await open();
    await press('Add movement');
    await type('Amount', '650');
    await press('Transport', 'radio');
    await press('Travel', 'radio');
    await press('Save');
    expect(await screen.findByText('You can take up to 600 € from Travel.')).toBeTruthy();
    await type('Amount', '450');
    await press('Save');

    expect(await screen.findByText('Paid from Travel')).toBeTruthy();
    expect(screen.getByText('Balance 1,550 €')).toBeTruthy();
  });

  it('R27: changing what paid an old expense says what it does to the free balance', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    setToday('2026-12-12');
    await record('salary', 200000, undefined, '2026-12-12');
    await open('/movements');
    await press(/Paid from Travel/);
    await press('Free balance', 'radio');
    await press('Save');

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe(
      'This change modifies your free balance by −450 €. Continue?',
    );
  });

  it('"Paid from" is only for expenses, and only with an open pocket', async () => {
    const id = await seedPocket('Travel', 0);
    await open('/movements/new');
    expect(await screen.findByText('Paid from')).toBeTruthy();
    await press('Salary', 'radio');
    expect(screen.queryByText('Paid from')).toBeNull();

    await closeSavingsPocket(mockDb, id);
    await act(async () => router.replace('/'));
    await press('Add movement');
    await screen.findByLabelText('Amount');
    await act(async () => {});
    expect(screen.queryByText('Paid from')).toBeNull();
  });

  it('a pocket chosen before changing the type does not pay an income', async () => {
    await seedPocket('Travel', 60000);
    await open('/movements/new');
    await press('Travel', 'radio');
    await press('Other income', 'radio');
    await type('Amount', '10');
    await press('Save');

    expect(await screen.findByText('+10 €')).toBeTruthy();
  });
});

describe('done for this cycle', () => {
  it('US4: the reminder goes away, and "Undo" brings it back', async () => {
    await open();
    expect(await screen.findByText('400 € still to save this cycle')).toBeTruthy();
    await press('Done for this cycle');
    expect(await screen.findByText('0 € still to save this cycle')).toBeTruthy();
    expect(screen.queryByText('Done for this cycle')).toBeNull();

    await press('Savings');
    await press('Undo');
    expect(await screen.findByText('Still to save: 400 €')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText('400 € still to save this cycle')).toBeTruthy();
  });

  it('US1: shows the total of the open pockets', async () => {
    await seedPocket('Livret A', 25000);
    await seedPocket('Travel', 60000);
    await open('/savings');
    expect(await screen.findByText('850 €')).toBeTruthy();
  });

  it('there is no reminder once the goal is reached', async () => {
    await seedPocket('Livret A', 40000);
    await open();
    await screen.findByText('Moved to Livret A');
    expect(screen.getByText('0 € still to save this cycle')).toBeTruthy();
    expect(screen.queryByText('Done for this cycle')).toBeNull();
    await press('Savings');
    expect(await screen.findByText('You reached your goal.')).toBeTruthy();
  });
});

describe('closing', () => {
  it('US5: asks before moving the money, closes, and can reopen', async () => {
    const id = await seedPocket('Travel', 60000);
    await open(`/savings/${id}`);
    await press('Close pocket');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0][1]).toMatch(/^600 € go back to your free balance/);
    await answer('Cancel');
    expect(screen.queryByText('Closed')).toBeNull();

    await press('Close pocket');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await answer('Close');
    expect(await screen.findByText('Closed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Move money in' })).toBeNull();

    await press('Reopen');
    expect(await screen.findByRole('button', { name: 'Move money in' })).toBeTruthy();
  });

  it('says that another pocket has its name', async () => {
    const id = await seedPocket('Travel', 0);
    await closeSavingsPocket(mockDb, id);
    await seedPocket('Travel', 0);
    await open(`/savings/${id}`);
    await press('Reopen');

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('Another pocket is called Travel');
    expect(screen.getByText('Closed')).toBeTruthy();
  });

  it('a movement of a closed pocket explains why it cannot be deleted', async () => {
    const id = await seedPocket('Travel', 60000);
    await closeSavingsPocket(mockDb, id);
    await open(`/savings/${id}`);
    await press(/Moved in/);
    await press('Delete');

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe('Travel is closed. Reopen it to change its money.');
  });
});

it('a pocket that does not exist says so', async () => {
  await open('/savings/999');
  expect(await screen.findByText('This pocket does not exist.')).toBeTruthy();
});
