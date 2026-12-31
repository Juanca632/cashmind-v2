/**
 * Automatic payments end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and the app state.
 */
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';

import type { Db } from '@/data/db';
import { insertFixedExpense, listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { addDays } from '@/domain/dates';

import { recordMovement } from '../movements/movementUseCases';
import { answer, openApp, press, type } from '../shared/testApp';
import { formatDate, today, toLocalDate } from '../shared/today';
import { payDueFixedCosts } from './cycleUseCases';
import { createStartedDb } from '../cycle/testing';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
let mockPicker: { onValueChange: (event: unknown, date: Date) => void } | null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  DateTimePicker: (props: NonNullable<typeof mockPicker>) => {
    mockPicker = props;
    return null;
  },
}));

let changeAppState: (state: AppStateStatus) => void;
const removeListener = jest.fn();
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
  changeAppState = listener as typeof changeAppState;
  return { remove: removeListener } as unknown as ReturnType<typeof AppState.addEventListener>;
});

beforeEach(async () => {
  // Back to the real date: some tests move it. `renderRouter` fakes the timers anyway.
  jest.useFakeTimers();
  mockDb = await createStartedDb();
  removeListener.mockReset();
});

const open = (initialUrl = '/') => openApp(initialUrl);

/** Checks the question that is open. */
const asked = async (title: string | RegExp, message: string | RegExp) => {
  const box = within(await screen.findByTestId('dialog'));
  expect(box.getByRole('header', { name: title })).toBeTruthy();
  expect(box.getByText(message)).toBeTruthy();
};

/** `days` from today; negative in the past. */
const inDays = (days: number) => addDays(today(), days);

/** Stored without paying it yet: the app does it when it opens. */
const seedRent = (nextDate: string, amountCents = 70000) =>
  insertFixedExpense(mockDb, {
    name: 'Rent',
    amountCents,
    frequency: 'monthly',
    nextDate,
    paymentDay: Number(nextDate.slice(8)),
    category: 'housing',
    active: true,
  });
const seedSalary = (amountCents = 200000) =>
  recordMovement(mockDb, {
    kind: 'salary',
    amountCents,
    date: inDays(-3),
    category: null,
    note: null,
  });

describe('paying automatically', () => {
  it('pays what is due before showing the list, as one row with its name', async () => {
    await seedRent(inDays(-1));
    await seedSalary(200000);
    await open();

    expect(await screen.findByLabelText('Balance 1,300 €')).toBeTruthy();
    expect(screen.getByText('Rent')).toBeTruthy();
    expect(screen.getByText('Fixed cost · Housing')).toBeTruthy();
    expect(screen.getByText('−700 €')).toBeTruthy();
    expect(screen.getByText(formatDate(inDays(-1)))).toBeTruthy();
    expect(screen.getByText('Set aside for fixed costs')).toBeTruthy();
    // The money set aside does not open anything.
    expect(screen.queryByRole('button', { name: /Set aside/ })).toBeNull();
  });

  it('coming back on another day pays and refreshes the list, once', async () => {
    await seedRent(inDays(2));
    await open();
    await screen.findByLabelText('Balance 0 €');

    await act(async () => changeAppState('background'));
    jest.setSystemTime(toLocalDate(inDays(2)));
    await act(async () => changeAppState('active'));
    expect(await screen.findByText('Fixed cost · Housing')).toBeTruthy();

    await act(async () => changeAppState('active'));
    expect(await listFixedPayments(mockDb)).toHaveLength(1);
  });

  it('pays at midnight if the app stays open', async () => {
    await seedRent(inDays(1));
    await open();
    await screen.findByLabelText('Balance 0 €');

    await act(async () => jest.advanceTimersByTime(24 * 60 * 60 * 1000));

    expect(await screen.findByText('Fixed cost · Housing')).toBeTruthy();
  });

  it('F7: a new day refreshes the first screen, also without anything to pay', async () => {
    jest.setSystemTime(toLocalDate('2026-12-08'));
    await recordMovement(mockDb, {
      kind: 'salary',
      amountCents: 70000,
      date: '2026-11-25',
      category: null,
      note: null,
    });
    await open();
    expect(await screen.findByText('You can spend ~43 € a day until 25 Dec')).toBeTruthy();

    // Coming back on another day.
    await act(async () => changeAppState('background'));
    jest.setSystemTime(toLocalDate('2026-12-20'));
    await act(async () => changeAppState('active'));
    expect(await screen.findByText('You can spend ~175 € a day until 25 Dec')).toBeTruthy();

    // Midnight with the app open.
    await act(async () => jest.advanceTimersByTime(24 * 60 * 60 * 1000));
    expect(await screen.findByText('You can spend ~233 € a day until 25 Dec')).toBeTruthy();
  });

  it('keeps what I am typing when payments are recorded', async () => {
    await seedRent(inDays(1));
    await open();
    await screen.findByLabelText('Balance 0 €');
    await press('Add movement');
    await type('Amount', '12.50');
    jest.setSystemTime(toLocalDate(inDays(1)));
    await act(async () => changeAppState('active'));

    expect(await listFixedPayments(mockDb)).toHaveLength(1);
    expect(screen.getByLabelText('Amount').props.value).toBe('12.50');

    // And the list behind the form is up to date.
    await act(async () => router.back());
    await answer('Leave');
    expect(await screen.findByText('Fixed cost · Housing')).toBeTruthy();
  });

  it('if it fails, says so, still opens, and tries again later', async () => {
    await seedRent(inDays(0));
    const transaction = mockDb.withTransactionAsync;
    mockDb.withTransactionAsync = () => Promise.reject(new Error('off'));
    await open();

    expect(await screen.findByLabelText('Balance 0 €')).toBeTruthy();
    await asked('Your fixed costs could not be updated', /Nothing was changed/);
    await answer('OK');

    mockDb.withTransactionAsync = transaction;
    await act(async () => changeAppState('active'));
    expect(await screen.findByText('Fixed cost · Housing')).toBeTruthy();
  });
});

describe('correcting a payment', () => {
  async function openPayment() {
    await seedRent(inDays(-1));
    await seedSalary();
    await open();
    await screen.findByText('Rent');
    await press(/^Rent/);
    expect((await screen.findByLabelText('Amount')).props.value).toBe('700');
  }

  it('R17: a different bill changes the balance and not the plan', async () => {
    await openPayment();
    expect(screen.getByText(/Changes here do not modify your plan/)).toBeTruthy();
    await type('Amount', '712');
    await type('Note', 'Water included');
    await press('Save');

    expect(await screen.findByLabelText('Balance 1,288 €')).toBeTruthy();
    expect(screen.getByText('−712 €')).toBeTruthy();
    expect(screen.getByText('Water included')).toBeTruthy();
    expect((await listFixedExpenses(mockDb))[0].amountCents).toBe(70000);
    expect(screen.getByText('Rent payment saved: 712 €.')).toBeTruthy();
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('says what is wrong and saves nothing', async () => {
    await openPayment();
    await type('Amount', '0');
    await press('Save');

    expect(await screen.findByText(/Enter an amount above 0/)).toBeTruthy();
    expect((await listFixedPayments(mockDb))[0].amountCents).toBe(70000);
  });

  it('is deleted only after confirming', async () => {
    await openPayment();
    await press('Delete payment');
    await asked(
      `Delete the Rent payment of ${formatDate(inDays(-1))}?`,
      'This change modifies your current balance by +700 €. The app will not record it again. This cannot be undone.',
    );
    await answer('Cancel');
    expect((await listFixedPayments(mockDb))[0].amountCents).toBe(70000);

    await press('Delete payment');
    await answer('Delete payment');
    expect(await screen.findByText('Rent payment deleted.')).toBeTruthy();
    expect(await screen.findByLabelText('Balance 2,000 €')).toBeTruthy();
    expect(screen.queryByText('Rent')).toBeNull();
  });

  it('R27: asks before changing a payment of a previous cycle', async () => {
    await seedRent(inDays(-10));
    await payDueFixedCosts(mockDb, today());
    await seedSalary();
    await open('/movements');
    await screen.findByText('Rent');
    await press(/^Rent/);
    await screen.findByLabelText('Amount');
    await type('Amount', '650');
    await press('Save');

    await asked(
      'Change a previous cycle?',
      'This change modifies your current balance by +50 €. Continue?',
    );
    await answer('Continue');
    expect(await screen.findByText('−650 €')).toBeTruthy();
  });

  it('one that does not exist cannot be opened, and there is a way out', async () => {
    await open('/movements/payment/99');
    expect(await screen.findByText('This payment no longer exists.')).toBeTruthy();
    await press('Go back');
    await waitFor(() => expect(screen.queryByText(/no longer exists/)).toBeNull());
    expect(screen.getByRole('tab', { name: 'Home' })).toBeTruthy();
  });
});

describe('the salary and the plan', () => {
  it('R24: warns when I record a salary that does not cover my fixed costs', async () => {
    await seedRent(inDays(20), 90000);
    await open('/movements/new');
    await screen.findByLabelText('Amount');
    await press('Salary', 'radio');
    await type('Amount', '800');
    await press('Save');

    expect(await screen.findByText('Set aside for fixed costs')).toBeTruthy();
    await asked('Your salary does not cover your fixed costs', /saved/);
  });

  it('FR-016: a date in the past asks first; the plan shows what is set aside', async () => {
    await seedSalary();
    await open('/plan');
    expect(await screen.findByLabelText('Set aside now: 0 €')).toBeTruthy();
    await press('Add fixed cost');
    await type('Name', 'Rent');
    await type('Amount', '700');
    await press(/^Next payment/);
    await act(async () => mockPicker!.onValueChange({}, toLocalDate(inDays(0))));
    await press('Housing', 'radio');
    await press('Save');

    await asked(
      'Record past payments?',
      'The next payment is already due. This records 1 payment: 700 € in total.',
    );
    await answer('Cancel');
    expect(await listFixedExpenses(mockDb)).toEqual([]);

    await act(async () => mockPicker!.onValueChange({}, toLocalDate(inDays(5))));
    await press('Save');
    expect(await screen.findByLabelText('Set aside now: 700 €')).toBeTruthy();
    expect(screen.queryByTestId('dialog')).toBeNull();
  });
});

it('FR-016: after I accept, says how many past payments were recorded', async () => {
  await seedSalary();
  await open('/plan/fixed/new');
  await type('Name', 'Rent');
  await type('Amount', '700');
  await press(/^Next payment/);
  await act(async () => mockPicker!.onValueChange({}, toLocalDate(inDays(0))));
  await press('Housing', 'radio');
  await press('Save');
  await answer('Save');

  const text = 'Rent added to your plan, with 1 payment: 700 € in total.';
  expect(await screen.findByText(text)).toBeTruthy();
  expect(await listFixedPayments(mockDb)).toHaveLength(1);
});

describe('typing numbers', () => {
  it.each([
    ['the savings %', '/plan', 'Savings %', '25', 'number-pad'],
    ['a movement', '/movements/new', 'Amount', '12.50', 'decimal-pad'],
    ['a fixed cost', '/plan/fixed/new', 'Amount', '12.50', 'decimal-pad'],
    ['a payment', '/movements/payment/1', 'Amount', '12.50', 'decimal-pad'],
  ])('%s keeps every key, in the same field', async (_what, url, label, text, keyboardType) => {
    if (url.includes('payment')) await seedRent(inDays(-1));
    await open(url);
    const field = await screen.findByLabelText(label);
    expect(field.props.keyboardType).toBe(keyboardType);
    await fireEvent.changeText(field, '');

    // One key at a time, always on the first field: a new one would lose the focus.
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.type(field, text);

    expect(screen.getByLabelText(label).props.value).toBe(text);
    expect(screen.getByLabelText(label)).toBe(field);
  });
});
