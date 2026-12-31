/**
 * The movement screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection and the date dialog.
 */
import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listMovements } from '@/data/movements';

import { recordMovement, type NewMovement as Input } from './movementUseCases';
import { createStartedDb, setToday } from '../cycle/testing';
import { answer, openApp, press, type } from '../shared/testApp';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));

/** The props of the open date dialog. */
let mockPicker: { maximumDate: Date; onValueChange: (event: unknown, date: Date) => void } | null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  DateTimePicker: (props: NonNullable<typeof mockPicker>) => {
    mockPicker = props;
    return null;
  },
}));

beforeEach(async () => {
  mockDb = await createStartedDb();
  mockPicker = null;
});
afterEach(() => jest.useRealTimers());

/** The question or the notice that is open. */
const dialog = async () => within(await screen.findByTestId('dialog'));

const seed = (kind: Input['kind'], amountCents: number, date: string, note = '') =>
  recordMovement(mockDb, {
    kind,
    amountCents,
    date,
    note,
    category: kind === 'expense' || kind === 'refund' ? 'groceries' : null,
  });

/** Two cycles, with an expense in each one. Balance: 3,900 €. */
async function seedTwoCycles() {
  await seed('salary', 200000, '2026-01-25');
  await seed('expense', 5000, '2026-02-10', 'Old one');
  await seed('salary', 200000, '2026-02-25');
  await seed('expense', 5000, '2026-02-26', 'New one');
}

describe('recording', () => {
  it('goes from an empty list to an expense in the list, and says what I can spend', async () => {
    await openApp('/movements');
    expect(await screen.findByText('No movements yet')).toBeTruthy();

    await press('Record the first one');
    await type('Amount', '12,50');
    await press('Eating out', 'radio');
    await type('Note', 'Pizza');
    await press('Save');

    expect(await screen.findByText('Expense saved. You can spend −12.50 €.')).toBeTruthy();
    expect((await screen.findAllByText('Expense · Eating out')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pizza').length).toBeGreaterThan(0);
    expect(screen.queryByText('No movements yet')).toBeNull();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });

  it('a salary has no category and opens its cycle', async () => {
    await openApp('/movements');
    await press('Add movement');
    await press('Eating out', 'radio');
    await press('Salary', 'radio');
    expect(screen.queryByRole('radio', { name: 'Eating out' })).toBeNull();

    await type('Amount', '2000');
    await press('Save');

    expect(await screen.findByText('Salary saved. You can spend 2,000 €.')).toBeTruthy();
    expect(await screen.findByText('+2,000 €')).toBeTruthy();
    expect(await listCycles(mockDb)).toHaveLength(1);
  });

  it('R24: a salary below the fixed costs is saved, and I am told', async () => {
    await insertFixedExpense(mockDb, {
      name: 'Rent',
      amountCents: 70000,
      frequency: 'monthly',
      nextDate: '2099-01-05',
      paymentDay: 5,
      category: 'housing',
      active: true,
    });
    await openApp('/movements/new');
    await press('Salary', 'radio');
    await type('Amount', '500');
    await press('Save');

    expect(
      (await dialog()).getByText('The salary is saved. This cycle has no savings goal.'),
    ).toBeTruthy();
    await answer('OK');
    expect(screen.queryByTestId('dialog')).toBeNull();
    expect(await listCycles(mockDb)).toHaveLength(1);
  });

  it('says what is wrong, keeps what I typed and saves nothing', async () => {
    await openApp('/movements/new');
    await type('Amount', '1.234');
    await press('Save');

    expect(await screen.findByText(/Enter an amount above 0/)).toBeTruthy();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByText('Not saved: check the fields marked in red.')).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('1.234');
    expect(await listMovements(mockDb)).toEqual([]);
  });

  it('R28: the date dialog ends today, and the picked date is saved', async () => {
    setToday('2026-12-30');
    await openApp('/movements');
    await press('Add movement');
    await type('Amount', '5');
    await press('Health', 'radio');
    await press(/^Date, /);
    expect(mockPicker!.maximumDate.toDateString()).toBe(new Date().toDateString());
    await act(async () => mockPicker!.onValueChange({}, new Date(2026, 1, 3, 0, 10)));
    await press('Save');

    expect(await screen.findByRole('header', { name: '3 Feb' })).toBeTruthy();
    expect((await listMovements(mockDb))[0].date).toBe('2026-02-03');
  });

  it('two fast taps on Save record it once', async () => {
    await openApp('/movements');
    await press('Add movement');
    await type('Amount', '5');
    await press('Health', 'radio');
    const save = screen.getByRole('button', { name: 'Save' });
    // Both taps arrive before React can render the disabled button.
    await act(async () => {
      save.props.onClick({});
      save.props.onClick({});
    });

    await screen.findByText(/^Expense saved/);
    expect(await listMovements(mockDb)).toHaveLength(1);
    // Without the guard, the second save breaks the transaction of the first one.
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('is saved even if what I can spend cannot be read', async () => {
    await openApp('/movements/new');
    await type('Amount', '5');
    await press('Health', 'radio');
    const transaction = mockDb.withTransactionAsync.bind(mockDb);
    mockDb.withTransactionAsync = async (task) => {
      await transaction(task);
      jest.spyOn(mockDb, 'getAllAsync').mockRejectedValueOnce(new Error('Busy'));
    };
    await press('Save');

    expect(await screen.findByText('Expense saved.')).toBeTruthy();
    expect(screen.queryByTestId('dialog')).toBeNull();
    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(await listMovements(mockDb)).toHaveLength(1);
  });
});

describe('the list', () => {
  it('groups the movements by day, with the year only when it is another one', async () => {
    setToday('2026-12-30');
    await seed('expense', 1000, '2025-12-30', 'Last year');
    await seed('expense', 1000, '2026-12-28', 'Monday');
    await seed('expense', 1000, '2026-12-29', 'Tuesday');
    await seed('expense', 1000, '2026-12-30', 'Bread');
    await seed('expense', 1000, '2026-12-30', 'Milk');
    await openApp('/movements');

    const list = within(await screen.findByTestId('movement-list'));
    const texts = list
      .getAllByText(/^(Today|Yesterday|\d+ [A-Z].*|Last year|Monday|Tuesday|Bread|Milk)$/)
      .map(({ props }) => props.children as string);
    expect(texts).toEqual([
      ...['Today', 'Milk', 'Bread'],
      ...['Yesterday', 'Tuesday'],
      ...['28 Dec', 'Monday'],
      ...['30 Dec 2025', 'Last year'],
    ]);
    expect(list.getByRole('header', { name: 'Yesterday' })).toBeTruthy();
  });

  it('keeps the chosen view when a form opens and closes over it', async () => {
    await openApp('/movements');
    await press('By category', 'radio');
    await press('Record an expense');
    await screen.findByLabelText('Amount');
    await press('Close');

    expect(screen.getByRole('radio', { name: 'By category' })).toBeChecked();
    expect(screen.getByText('Nothing spent yet')).toBeTruthy();
  });
});

describe('correcting', () => {
  it('R27: shows the effect of a change in a previous cycle and waits for my answer', async () => {
    await seedTwoCycles();
    await openApp('/movements');
    await press(/Old one/);
    expect((await screen.findByLabelText('Amount')).props.value).toBe('50');
    await type('Amount', '15');
    await press('Save');

    const message = 'This change modifies your current balance by +35 €. Continue?';
    expect((await dialog()).getByText(message)).toBeTruthy();
    await answer('Cancel');
    expect((await listMovements(mockDb)).map((m) => m.amountCents)).toContain(5000);
    expect(screen.getByLabelText('Amount').props.value).toBe('15');

    await press('Save');
    await answer('Continue');
    // Back in the list that opened it.
    expect(await screen.findByText('−15 €')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(screen.getByText('Expense saved. You can spend 3,935 €.')).toBeTruthy();
  });

  it('saves a change in the current cycle without asking', async () => {
    await seedTwoCycles();
    await openApp('/movements');
    await press(/New one/);
    await type('Amount', '40');
    await press('Save');

    expect(await screen.findByText('Expense saved. You can spend 3,910 €.')).toBeTruthy();
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('D2: deleting a salary warns about its cycle', async () => {
    await seedTwoCycles();
    const salary = (await listMovements(mockDb)).find(({ date }) => date === '2026-02-25')!;
    await openApp('/movements');
    await screen.findByText(/New one/);
    await act(async () => router.navigate(`/movements/${salary.id}`));
    await press('Delete');

    const message = 'The cycle this salary started is deleted too. This cannot be undone.';
    expect((await dialog()).getByText(message)).toBeTruthy();
    await answer('Delete');

    expect(await screen.findByText('Movement deleted.')).toBeTruthy();
    expect(await screen.findAllByText('+2,000 €')).toHaveLength(1);
    expect(await listCycles(mockDb)).toHaveLength(1);
    await press('Home', 'tab');
    expect(await screen.findByLabelText('Balance 1,900 €')).toBeTruthy();
  });

  it('correcting a field takes away its error, and only its own', async () => {
    await openApp('/movements/new');
    await press('Save');
    await type('Amount', '10');
    expect(screen.queryByText(/Enter an amount above 0/)).toBeNull();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    await press('Leisure', 'radio');
    expect(screen.queryByText(/marked in red/)).toBeNull();
  });

  it('changing the kind forgets the errors of the other one', async () => {
    await openApp('/movements/new');
    await type('Amount', '10');
    await press('Save');
    expect(await screen.findByText('Choose a category.')).toBeTruthy();
    await press('Salary', 'radio');
    expect(screen.queryByText(/marked in red/)).toBeNull();
  });

  it('deletes nothing if I cancel', async () => {
    await seedTwoCycles();
    await openApp('/movements');
    await press(/New one/);
    await press('Delete');
    await answer('Cancel');

    expect(screen.getByLabelText('Amount')).toBeTruthy();
    expect(screen.queryByText('Movement deleted.')).toBeNull();
    expect((await listMovements(mockDb)).map(({ note }) => note)).toContain('New one');
  });

  it('keeps the form open when saving fails', async () => {
    await seedTwoCycles();
    await openApp('/movements');
    await press(/New one/);
    await type('Amount', '40');
    await mockDb.execAsync('DROP TABLE cycles');
    await press('Save');

    expect((await dialog()).getByText('It was not saved')).toBeTruthy();
    await answer('OK');
    expect(screen.getByLabelText('Amount').props.value).toBe('40');
    expect(screen.queryByText(/^Expense saved/)).toBeNull();
  });

  it('a link to a movement that was deleted says so, and leads out', async () => {
    await openApp('/movements/99');
    expect(await screen.findByText('This movement no longer exists.')).toBeTruthy();
    await press('Go back');

    expect(screen.queryByText('This movement no longer exists.')).toBeNull();
    expect(screen).toHavePathname('/');
  });
});

describe('navigation', () => {
  /** Two taps that arrive before React can render anything in between. */
  const doubleTap = (name: RegExp | string) => {
    const button = screen.getByRole('button', { name });
    return act(async () => {
      button.props.onClick({});
      button.props.onClick({});
    });
  };

  it.each([
    ['a row', /New one/],
    ['"Add movement"', 'Add movement'],
  ])('a double tap on %s opens one form', async (_where, name) => {
    await seedTwoCycles();
    await openApp('/movements');
    await screen.findByText('New one');
    await doubleTap(name);
    await screen.findByLabelText('Amount');

    await act(async () => router.back());

    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(screen.getByText('New one')).toBeTruthy();
  });

  it('saving goes to the first screen when the form was opened from a link', async () => {
    await openApp('/movements/new');
    await type('Amount', '30');
    await press('Health', 'radio');
    await press('Save');

    expect(await screen.findByText('Expense · Health')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });

  it('asks before losing what I wrote', async () => {
    await openApp('/movements');
    await press('Add movement');
    // Only the type changed.
    await press('Refund', 'radio');
    await press('Close');
    await answer('Keep editing');
    expect(screen.getByRole('radio', { name: 'Refund' })).toBeChecked();

    await press('Close');
    await answer('Leave');
    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(await listMovements(mockDb)).toEqual([]);
  });

  it('cannot leave the form while it is saving, so the list is never out of date', async () => {
    await openApp('/movements');
    await press('Add movement');
    await type('Amount', '30');
    await press('Health', 'radio');

    // Keep the save waiting until the test lets it go.
    let release = () => {};
    const waiting = new Promise<void>((resolve) => (release = resolve));
    const transaction = mockDb.withTransactionAsync.bind(mockDb);
    mockDb.withTransactionAsync = async (task) => {
      await waiting;
      await transaction(task);
    };
    await press('Save');
    await act(async () => router.back());
    expect(screen.getByLabelText('Amount')).toBeTruthy();

    await act(async () => release());
    expect(await screen.findByText('Expense · Health')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });
});
