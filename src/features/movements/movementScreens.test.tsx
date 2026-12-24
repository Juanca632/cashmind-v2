/**
 * The movement screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and Android's alert.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';

import RootLayout from '@/app/_layout';
import EditMovement from '@/app/movements/[id]';
import Index from '@/app/index';
import AllMovements from '@/app/movements/index';
import NewMovement from '@/app/movements/new';
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { recordMovement, type NewMovement as Input } from './movementUseCases';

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

const alert = jest.spyOn(Alert, 'alert');

beforeEach(async () => {
  mockDb = await createMigratedDb();
  mockPicker = null;
  alert.mockReset();
});

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      'movements/index': AllMovements,
      'movements/new': NewMovement,
      'movements/[id]': EditMovement,
    },
    { initialUrl },
  );

const press = (name: string | RegExp, role = 'button') =>
  fireEvent.press(screen.getByRole(role as 'button', { name }));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

/** Presses a button of the last alert. */
async function answer(text: string) {
  const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)!.onPress!());
}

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
  it('goes from an empty list to an expense in the list, with the new balance', async () => {
    await open();
    expect(await screen.findByText('0 €')).toBeTruthy();
    expect(screen.getByText(/No movements yet/)).toBeTruthy();

    await press('Add movement');
    await type('Amount', '12,50');
    await press('Eating out', 'radio');
    await type('Note', 'Pizza');
    await press('Save');

    expect(await screen.findByText('Expense · Eating out')).toBeTruthy();
    expect(screen.getByText('Pizza')).toBeTruthy();
    expect(screen.getByText('Balance −12.50 €')).toBeTruthy();
  });

  it('a salary has no category and opens its cycle', async () => {
    await open();
    await screen.findByText('0 €');
    await press('Add movement');
    await press('Eating out', 'radio');
    await press('Salary', 'radio');
    expect(screen.queryByRole('radio', { name: 'Eating out' })).toBeNull();

    await type('Amount', '2000');
    await press('Save');

    expect(await screen.findByText('+2,000 €')).toBeTruthy();
    expect(await listCycles(mockDb)).toHaveLength(1);
  });

  it('says what is wrong, keeps what I typed and saves nothing', async () => {
    await open();
    await screen.findByText('0 €');
    await press('Add movement');
    await type('Amount', '1.234');
    await press('Save');

    expect(await screen.findByText(/Enter an amount above 0/)).toBeTruthy();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('1.234');
    expect(await listMovements(mockDb)).toEqual([]);
  });

  it('R28: the date dialog ends today, and the picked date is saved', async () => {
    await open();
    await screen.findByText('0 €');
    await press('Add movement');
    await type('Amount', '5');
    await press('Health', 'radio');
    await press(/^Date, /);
    expect(mockPicker!.maximumDate.toDateString()).toBe(new Date().toDateString());
    await act(async () => mockPicker!.onValueChange({}, new Date(2026, 1, 3, 0, 10)));
    await press('Save');

    expect(await screen.findByText('3 Feb 2026')).toBeTruthy();
  });

  it('two fast taps on Save record it once', async () => {
    await open();
    await screen.findByText('0 €');
    await press('Add movement');
    await type('Amount', '5');
    await press('Health', 'radio');
    const save = screen.getByRole('button', { name: 'Save' });
    // Both taps arrive before React can render the disabled button.
    await act(async () => {
      save.props.onClick({});
      save.props.onClick({});
    });

    await screen.findByText('Expense · Health');
    expect(await listMovements(mockDb)).toHaveLength(1);
    // Without the guard, the second save breaks the transaction of the first one.
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('correcting', () => {
  it('R27: shows the effect of a change in a previous cycle and waits for my answer', async () => {
    await seedTwoCycles();
    await open();
    await screen.findByText('New one');
    await press('All movements');
    await screen.findByText('Old one');
    await press(/Old one/);
    expect((await screen.findByLabelText('Amount')).props.value).toBe('50');
    await type('Amount', '15');
    await press('Save');

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0][1]).toBe(
      'This change modifies your current balance by +35 €. Continue?',
    );
    await answer('Cancel');
    expect((await listMovements(mockDb)).map((m) => m.amountCents)).toContain(5000);
    expect(screen.getByLabelText('Amount').props.value).toBe('15');

    await press('Save');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await answer('Continue');
    // Back in the list that opened it.
    expect(await screen.findByText('−15 €')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText('Balance 3,935 €')).toBeTruthy();
  });

  it('saves a change in the current cycle without asking', async () => {
    await seedTwoCycles();
    await open();
    await screen.findByText('New one');
    await press(/New one/);
    await screen.findByLabelText('Amount');
    await type('Amount', '40');
    await press('Save');

    expect(await screen.findByText('Balance 3,910 €')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('D2: deleting a salary warns about its cycle', async () => {
    await seedTwoCycles();
    await open();
    await screen.findByText('New one');
    await press(/25 Feb 2026/);
    await screen.findByLabelText('Amount');
    await press('Delete');

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe(
      'The cycle this salary started is deleted too. This cannot be undone.',
    );
    await answer('Delete');
    expect(await screen.findByText('Balance 1,900 €')).toBeTruthy();
    expect(await listCycles(mockDb)).toHaveLength(1);
  });

  it('keeps the form open when saving fails', async () => {
    await seedTwoCycles();
    await open();
    await screen.findByText('New one');
    await press(/New one/);
    await screen.findByLabelText('Amount');
    await mockDb.execAsync('DROP TABLE cycles');
    await press('Save');

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('Something went wrong');
    expect(screen.getByLabelText('Amount')).toBeTruthy();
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
    await open();
    await screen.findByText('New one');
    await doubleTap(name);
    await screen.findByLabelText('Amount');

    await act(async () => router.back());

    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(screen.getByText('New one')).toBeTruthy();
  });

  it('saving goes to the list even when the form was the first screen', async () => {
    await open('/movements/new');
    await type('Amount', '30');
    await press('Health', 'radio');
    await press('Save');

    expect(await screen.findByText('Expense · Health')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });

  it('cannot leave the form while it is saving, so the list is never out of date', async () => {
    await open();
    await screen.findByText('0 €');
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
