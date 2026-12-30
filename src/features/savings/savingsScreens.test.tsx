/**
 * The savings screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection and the date dialog.
 */
import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';

import { answer, openApp, press, type } from '../shared/testApp';
import { createStartedDb, setToday } from '../cycle/testing';
import { recordMovement } from '../movements/movementUseCases';
import { saveSavingsPercent } from '../plan/planUseCases';
import { closeSavingsPocket, createPocket, recordMove } from './savingsUseCases';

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

const asks = async (message: string | RegExp) =>
  expect(await screen.findByText(message)).toBeTruthy();

describe('saving', () => {
  it('US1: from the first screen, creates a pocket and moves money to it', async () => {
    await openApp();
    await press('Pockets', 'tab');
    expect(await screen.findByText('No pockets yet')).toBeTruthy();
    await press('New pocket');
    await press('Create pocket');
    expect(await screen.findByText('Enter a name.')).toBeTruthy();
    await type('Name', 'Livret A');
    await press('Create pocket');
    expect(await screen.findByText('Livret A created. Now move money to it.')).toBeTruthy();

    await press(/Livret A/);
    await press('Move money in');
    expect(await screen.findByText('Free balance: 2,000 €')).toBeTruthy();
    await type('Amount', '250');
    await press('Move 250 €');

    expect(await screen.findByText('250 € moved to Livret A. It has 250 € now.')).toBeTruthy();
    expect(await screen.findByText('Moved in')).toBeTruthy();
    expect(screen.getByText('250 €')).toBeTruthy();
    expect(screen.getByText('+250 € this cycle')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText('150 € still to save')).toBeTruthy();
    expect(screen.getByText('250 € of 400 € saved this cycle')).toBeTruthy();
    expect(screen.getByTestId('progress', { includeHiddenElements: true })).toHaveStyle({
      width: '62.5%',
    });
    await press('Home', 'tab');
    expect(await screen.findByText('Moved to Livret A')).toBeTruthy();
    expect(screen.getByLabelText('150 € still to save this cycle')).toBeTruthy();
  });

  it('FR-007: says how much is free, and keeps what I typed', async () => {
    const id = await seedPocket('Livret A', 0);
    await openApp(`/savings/${id}/move?direction=in`);
    await type('Amount', '2500');
    await press('Move 2,500 €');

    expect(
      await screen.findByText('You can move up to 2,000 € from your free balance.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('2500');
    expect(await listMovements(mockDb)).toHaveLength(1);
  });

  it('renames a pocket, but not to the name of another one', async () => {
    await seedPocket('Travel', 0);
    const id = await seedPocket('Livret A', 0);
    await openApp('/pockets');
    await act(async () => router.navigate(`/savings/${id}`));
    await press('Rename');
    await type('Name', 'travel');
    await press('Save');
    expect(await screen.findByText(/already have an open pocket/)).toBeTruthy();
    await type('Name', 'Japan');
    await press('Save');

    expect(await screen.findByText('Now it is called Japan.')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByRole('button', { name: /Japan/ })).toBeTruthy();
  });

  it('shows what a move will do, and offers what is left to save', async () => {
    const id = await seedPocket('Livret A', 25000);
    await openApp(`/savings/${id}/move?direction=in`);
    expect(await screen.findByText('1,750 €')).toBeTruthy();
    expect(screen.queryByText(/you reach your goal/)).toBeNull();
    await press('What is left to save: 150 €');
    expect(screen.getByLabelText('Amount').props.value).toBe('150');
    expect(screen.getByText('1,600 €')).toBeTruthy();
    expect(screen.getByText('400 €')).toBeTruthy();
    expect(screen.getByText(/you reach your goal/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move 150 €' })).toBeTruthy();
  });

  it('asks before leaving a move that is not saved, also with a quick amount', async () => {
    const id = await seedPocket('Livret A', 25000);
    await openApp(`/savings/${id}`);
    await press('Take money out');
    await press('Everything: 250 €');
    await press('Close');
    await answer('Keep editing');
    expect(screen.getByLabelText('Amount').props.value).toBe('250');
    await press('Close');
    await answer('Leave');
    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(await listMovements(mockDb)).toHaveLength(2);
  });
});

describe('taking out and correcting', () => {
  it('US2: refuses more than the pocket holds, and then takes money out', async () => {
    const id = await seedPocket('Livret A', 10000);
    await openApp(`/savings/${id}`);
    await press('Take money out');
    await type('Amount', '150');
    await press('Take out 150 €');
    expect(await screen.findByText('You can take up to 100 € from Livret A.')).toBeTruthy();
    await type('Amount', '40');
    await press('Take out 40 €');

    expect(await screen.findByText('40 € taken out of Livret A. It has 60 € now.')).toBeTruthy();
    expect(await screen.findByText('Taken out')).toBeTruthy();
    expect(screen.getByText('60 €')).toBeTruthy();
  });

  it('D3: says why a move that is already spent cannot be lowered or deleted', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    await openApp(`/savings/${id}`);
    await press(/Moved in/);
    await type('Amount', '400');
    await press('Save');
    const reason = 'Travel would be 50 € short: that money is already used.';
    expect(await screen.findByText(reason)).toBeTruthy();

    await press('Delete');
    expect(await screen.findByText('This move cannot be deleted')).toBeTruthy();
    expect(await listMovements(mockDb)).toHaveLength(3);
  });

  it('deleting a move says what it does to the free balance, and goes back to the pocket', async () => {
    const id = await seedPocket('Travel', 60000);
    await openApp('/pockets');
    await act(async () => router.navigate(`/savings/${id}`));
    await press(/Moved in/);
    await press('Delete');
    await asks('This change modifies your free balance by +600 €. This cannot be undone.');
    await answer('Delete');

    expect(await screen.findByText('Move deleted.')).toBeTruthy();
    expect(await screen.findByText('No movements yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move money in' })).toBeTruthy();
  });

  it('a correction says the most I can use, not what the place holds now', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    await openApp(`/savings/${id}`);
    await press(/Expense · Transport/);
    await type('Amount', '650');
    await press('Save');
    // Travel holds 150 €, but this expense can go up to 600 €.
    expect(await screen.findByText('You can take up to 600 € from Travel.')).toBeTruthy();

    await act(async () => router.back());
    await answer('Leave');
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
    await openApp(`/savings/${id}`);
    await press(/Moved in/);
    await type('Amount', '500');
    await press('Save');
    await asks('This change modifies your free balance by +100 €. Continue?');
    await answer('Cancel');
    expect((await listMovements(mockDb)).map((m) => m.amountCents)).toContain(60000);

    await press('Save');
    await answer('Continue');
    expect(await screen.findByText('+500 €')).toBeTruthy();
  });

  it('keeps the note, and the list says where the money was taken from', async () => {
    const id = await seedPocket('Livret A', 10000);
    await openApp();
    await act(async () => router.navigate(`/savings/${id}/move?direction=out`));
    await type('Amount', '40');
    await type('Note', ' New tyres ');
    await press('Take out 40 €');

    expect(await screen.findByText('Taken from Livret A')).toBeTruthy();
    expect(screen.getByText('New tyres')).toBeTruthy();
  });

  it('editing a move that is the first screen ends in the list', async () => {
    await seedPocket('Travel', 60000);
    const move = (await listMovements(mockDb)).find((m) => m.kind === 'transfer')!;
    await openApp(`/movements/${move.id}`);
    await type('Amount', '500');
    await press('Save');

    expect(await screen.findByText('Moved to Travel')).toBeTruthy();
    expect(screen.getByText('500 €')).toBeTruthy();
  });
});

describe('paying from a pocket', () => {
  it('US3: the flight comes out of Travel, and the list says so', async () => {
    await seedPocket('Travel', 60000);
    await openApp();
    await press('Add movement');
    await type('Amount', '650');
    await press('Transport', 'radio');
    await press('Travel', 'radio');
    await press('Save');
    expect(await screen.findByText('You can take up to 600 € from Travel.')).toBeTruthy();
    await type('Amount', '450');
    await press('Save');

    expect(await screen.findByText('Paid from Travel')).toBeTruthy();
    expect(screen.getByLabelText('Balance 1,550 €')).toBeTruthy();
  });

  it('R27: changing what paid an old expense says what it does to the free balance', async () => {
    const id = await seedPocket('Travel', 60000);
    await record('expense', 45000, id);
    setToday('2026-12-12');
    await record('salary', 200000, undefined, '2026-12-12');
    await openApp('/movements');
    await press(/Paid from Travel/);
    await press('Free balance', 'radio');
    await press('Save');

    await asks('This change modifies your free balance by −450 €. Continue?');
  });

  it('"Paid from" is only for expenses, and only with an open pocket', async () => {
    const id = await seedPocket('Travel', 0);
    await openApp('/movements/new');
    expect(await screen.findByText('Paid from')).toBeTruthy();
    await press('Salary', 'radio');
    expect(screen.queryByText('Paid from')).toBeNull();

    await closeSavingsPocket(mockDb, id);
    await press('Close');
    await answer('Leave');
    await press('Add movement');
    await screen.findByLabelText('Amount');
    await act(async () => {});
    expect(screen.queryByText('Paid from')).toBeNull();
  });

  it('a pocket chosen before changing the type does not pay an income', async () => {
    await seedPocket('Travel', 60000);
    await openApp('/movements/new');
    await press('Travel', 'radio');
    await press('Other income', 'radio');
    await type('Amount', '10');
    await press('Save');

    expect(await screen.findByText('+10 €')).toBeTruthy();
  });
});

describe('done for this cycle', () => {
  it('US4: the reminder goes away, and "Undo" brings it back', async () => {
    await openApp();
    expect(await screen.findByLabelText('400 € still to save this cycle')).toBeTruthy();
    await press('Done for this cycle');
    expect(await screen.findByLabelText('0 € still to save this cycle')).toBeTruthy();
    expect(screen.queryByText('Done for this cycle')).toBeNull();

    await press('Pockets', 'tab');
    expect(await screen.findByText('You are done for this cycle.')).toBeTruthy();
    await press('Undo');
    expect(await screen.findByText('400 € still to save')).toBeTruthy();
    await press('Home', 'tab');
    expect(await screen.findByLabelText('400 € still to save this cycle')).toBeTruthy();
  });

  it('US1: shows the total of the open pockets', async () => {
    await seedPocket('Livret A', 25000);
    await seedPocket('Travel', 60000);
    await openApp('/pockets');
    expect(await screen.findByText('850 €')).toBeTruthy();
  });

  it('there is no reminder once the goal is reached', async () => {
    await seedPocket('Livret A', 40000);
    await openApp();
    await screen.findByText('Moved to Livret A');
    expect(screen.getByLabelText('0 € still to save this cycle')).toBeTruthy();
    expect(screen.queryByText('Done for this cycle')).toBeNull();
    await press('Pockets', 'tab');
    expect(await screen.findByText('You reached your goal.')).toBeTruthy();
  });
});

describe('closing', () => {
  it('US5: asks before moving the money, closes, and can reopen', async () => {
    const id = await seedPocket('Travel', 60000);
    await openApp(`/savings/${id}`);
    await press('Close pocket');
    await asks(/^600 € go back to your free balance/);
    await answer('Cancel');
    expect(screen.queryByText('Closed')).toBeNull();

    await press('Close pocket');
    await answer('Close pocket');
    const closed = 'Travel is closed. 600 € are back in your free balance.';
    expect(await screen.findByText(closed)).toBeTruthy();
    expect(await screen.findByText('Closed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Move money in' })).toBeNull();

    await press('Reopen');
    expect(await screen.findByText('Travel is open again.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Move money in' })).toBeTruthy();
  });

  it('says that another pocket has its name', async () => {
    const id = await seedPocket('Travel', 0);
    await closeSavingsPocket(mockDb, id);
    await seedPocket('Travel', 0);
    await openApp(`/savings/${id}`);
    await press('Reopen');

    await asks('Another pocket is called Travel');
    expect(screen.getByText('Closed')).toBeTruthy();
  });

  it('a movement of a closed pocket explains why it cannot be deleted', async () => {
    const id = await seedPocket('Travel', 60000);
    await closeSavingsPocket(mockDb, id);
    await openApp(`/savings/${id}`);
    await press(/Moved in/);
    await press('Delete');

    await asks('Travel is closed. Reopen it to change its money.');
  });
});

describe('a pocket that does not exist', () => {
  it('says so, and leads to the pockets', async () => {
    await openApp('/savings/999');
    expect(await screen.findByText('This pocket does not exist.')).toBeTruthy();
    await press('See my pockets');
    expect(screen).toHavePathname('/pockets');
  });

  it.each(['edit', 'move'])('its form says so and can be closed: %s', async (form) => {
    await openApp(`/savings/999/${form}`);
    expect(await screen.findByText('This pocket does not exist.')).toBeTruthy();
    await press('Go back');
    expect(screen).toHavePathname('/');
  });
});
