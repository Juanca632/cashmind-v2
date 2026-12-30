/**
 * The budget screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and Android's alert.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, type AlertButton } from 'react-native';

import RootLayout from '@/app/_layout';
import BudgetRoute from '@/app/budgets/[id]/index';
import EditBudget from '@/app/budgets/[id]/edit';
import PayBudget from '@/app/budgets/[id]/pay';
import EditBudgetPayment from '@/app/budgets/[id]/payment';
import NewBudget from '@/app/budgets/new';
import Index from '@/app/index';
import AllMovements from '@/app/movements/index';
import NewMovement from '@/app/movements/new';
import Pockets from '@/app/pockets';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';

import { createStartedDb, setToday } from '../cycle/testing';
import { toIsoDate } from '../shared/today';
import { recordMovement } from '../movements/movementUseCases';
import { addFixedCost, saveSavingsPercent } from '../plan/planUseCases';
import { cancelBudget, createBudget, loadBudgetPayment, payBudget } from './budgetUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
/** The props of the open date dialog. */
interface PickerProps {
  value: Date;
  minimumDate?: Date;
  onValueChange: (event: unknown, date: Date) => void;
}
let mockPicker: PickerProps | null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  DateTimePicker: (props: PickerProps) => {
    mockPicker = props;
    return null;
  },
}));

const alert = jest.spyOn(Alert, 'alert');

/** The base example of the rules: can spend 700 €, 1,100 € free. */
beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createStartedDb();
  mockPicker = null;
  alert.mockReset();
  await saveSavingsPercent(mockDb, 20);
  await addFixedCost(mockDb, {
    name: 'Rent',
    amountCents: 90000,
    frequency: 'monthly',
    nextDate: '2027-01-28',
    category: 'housing',
  });
  await salary('2026-12-01');
});
afterEach(() => jest.useRealTimers());

const salary = (date: string) =>
  recordMovement(mockDb, { kind: 'salary', amountCents: 200000, date, category: null, note: null });

async function seedBudget(amountCents = 6000, name = 'Birthday gift'): Promise<number> {
  await createBudget(mockDb, { name, amountCents, dueDate: null });
  return (await listPockets(mockDb)).at(-1)!.id;
}
const seedPayment = (id: number, amountCents: number) =>
  payBudget(mockDb, id, { amountCents, date: '2026-12-10', category: 'leisure', note: null });

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      pockets: Pockets,
      'budgets/new': NewBudget,
      'budgets/[id]/index': BudgetRoute,
      'budgets/[id]/edit': EditBudget,
      'budgets/[id]/pay': PayBudget,
      'budgets/[id]/payment': EditBudgetPayment,
      'movements/index': AllMovements,
      'movements/new': NewMovement,
    },
    { initialUrl },
  );

const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
const canSpendIs = async (text: string) =>
  waitFor(() => expect(screen.getByTestId('can-spend')).toHaveTextContent(text));

/** Presses a button of the last alert, and returns its message. */
async function answer(text: string): Promise<string> {
  await waitFor(() => expect(alert).toHaveBeenCalled());
  const [, message, buttons] = alert.mock.calls.at(-1)!;
  await act(async () => (buttons as AlertButton[]).find((b) => b.text === text)!.onPress!());
  return message!;
}

it('US1: from the first screen, sets 60 € aside for a gift', async () => {
  await open();
  await canSpendIs('700 €');
  await press('Pockets');
  expect(await screen.findByText(/No budgets/)).toBeTruthy();
  await press('New budget');
  expect(await screen.findByText('Free balance: 1,100 €')).toBeTruthy();
  await press('Save');
  expect(await screen.findByText('Enter a name.')).toBeTruthy();
  expect(screen.getByText(/Enter an amount above 0/)).toBeTruthy();
  await type('Name', 'Birthday gift');
  await type('Amount', '1200');
  await press('Save');
  expect(await screen.findByText('You can set aside up to 1,100 €.')).toBeTruthy();
  await type('Amount', '60');
  await press('Save');

  expect(await screen.findByRole('button', { name: /Birthday gift.*60 €/ })).toBeTruthy();
  await seedBudget(10000, 'Car repair');
  await act(async () => router.navigate('/budgets/new'));
  await act(async () => router.back());
  // Each total counts only its own pockets.
  expect(await screen.findByText('160 €')).toBeTruthy();
  expect(screen.getByText('Total in budgets')).toBeTruthy();
  expect(screen.getByText('Total savings')).toBeTruthy();
});

it('US2: pays it with 70 € from its screen, and the lists show one expense', async () => {
  await seedBudget();
  await open('/pockets');
  await press(/Birthday gift/);
  await press('Pay');
  expect((await screen.findByLabelText('Amount')).props.value).toBe('60');
  expect(screen.getByText('10 Dec 2026')).toBeTruthy();
  await press('Pay');
  expect(await screen.findByText('Choose a category.')).toBeTruthy();
  await type('Amount', '70');
  await press('Leisure', 'radio');
  await press('Pay');

  expect(await screen.findByText(/No budgets/)).toBeTruthy();
  await act(async () => screen.unmount());
  await open();
  await canSpendIs('630 €');
  expect(screen.getByText('Expense · Leisure')).toBeTruthy();
  expect(screen.getByText('Paid from Birthday gift')).toBeTruthy();
  expect(screen.getByText('−70 €')).toBeTruthy();
  expect(screen.getByText('Set aside for Birthday gift')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Set aside for/ })).toBeNull();
});

it('US3: changes its amount, then cancels it after confirming', async () => {
  const id = await seedBudget();
  await open(`/budgets/${id}`);
  await press('Edit');
  expect((await screen.findByLabelText('Name')).props.value).toBe('Birthday gift');
  await type('Name', 'Concert');
  await type('Amount', '1200');
  await press('Save');
  expect(await screen.findByText('You can set aside up to 1,100 €.')).toBeTruthy();
  await type('Amount', '80');
  await press('Save');
  expect(await screen.findByText('Concert')).toBeTruthy();
  expect(await screen.findByText('80 €')).toBeTruthy();

  await press('Cancel budget');
  expect(await answer('Keep it')).toBe('80 € go back to your free balance.');
  expect(screen.getByText('Concert')).toBeTruthy();
  await press('Cancel budget');
  await answer('Cancel budget');
  expect(await screen.findByText(/No budgets/)).toBeTruthy();
});

it('US4: corrects a payment from the list, then deletes it', async () => {
  const id = await seedBudget();
  await seedPayment(id, 7000);
  await open();
  await press(/Birthday gift.*−70 €/);
  expect((await screen.findByLabelText('Amount')).props.value).toBe('70');
  await type('Amount', '55');
  await type('Note', 'Two seats');
  await press('Health', 'radio');
  await press('Save');
  await canSpendIs('645 €');
  expect(alert).not.toHaveBeenCalled();

  await press(/Birthday gift.*−55 €/);
  expect((await screen.findByLabelText('Note')).props.value).toBe('Two seats');
  expect(screen.getByRole('radio', { name: 'Health' })).toBeChecked();
  await press('Delete');
  await answer('Cancel');
  expect(await loadBudgetPayment(mockDb, id)).toMatchObject({ payment: { amountCents: 5500 } });
  await press('Delete');
  expect(await answer('Delete')).toBe(
    'Birthday gift opens again with 60 €. This change modifies your current balance by +55 € and your free balance by −5 €.',
  );
  await canSpendIs('640 €');
  expect(screen.queryByText('Paid from Birthday gift')).toBeNull();
  await press('Pockets');
  expect(await screen.findByRole('button', { name: /Birthday gift.*60 €/ })).toBeTruthy();
});

it('US4, R27: asks before correcting a payment of a previous cycle', async () => {
  const id = await seedBudget();
  await seedPayment(id, 7000);
  setToday('2027-01-02');
  await salary('2027-01-01');
  const before = await listMovements(mockDb);
  await open(`/budgets/${id}/payment`);
  await type('Amount', '55');
  await press('Save');
  expect(await answer('Cancel')).toBe(
    'This change modifies your current balance by +15 €. Continue?',
  );
  expect(await listMovements(mockDb)).toEqual(before);
  await press('Save');
  await answer('Continue');
  await waitFor(async () =>
    expect(await loadBudgetPayment(mockDb, id)).toMatchObject({ payment: { amountCents: 5500 } }),
  );
  // The form closes: what it does later would reach the next test.
  expect(await screen.findByText('Add movement')).toBeTruthy();
});

it('FR-015: shows the money that goes back when I cancel a budget', async () => {
  await cancelBudget(mockDb, await seedBudget());
  await open('/movements');
  expect(await screen.findByText('Back from Birthday gift')).toBeTruthy();
  expect(screen.getByText('Set aside for Birthday gift')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Birthday gift/ })).toBeNull();
});

it('does not offer budgets in "Paid from" of a new movement', async () => {
  await seedBudget();
  await open('/movements/new');
  expect(await screen.findByLabelText('Amount')).toBeTruthy();
  await act(async () => {});
  expect(screen.queryByText('Paid from')).toBeNull();
});

it.each(['', '/edit', '/pay'])(
  'says that a paid budget is not open: /budgets/id%s',
  async (path) => {
    const id = await seedBudget();
    await seedPayment(id, 6000);
    await open(`/budgets/${id}${path}`);
    expect(await screen.findByText('This budget is not open.')).toBeTruthy();
  },
);

describe('the date (R16, R29)', () => {
  const choose = async (year: number, month: number, day: number) =>
    act(async () => mockPicker!.onValueChange({}, new Date(year, month - 1, day, 12)));

  it('US2: gives a new budget a date, shows it, and removes it', async () => {
    await open();
    await press('Pockets');
    await press('New budget');
    await type('Name', 'Birthday gift');
    await type('Amount', '60');
    expect(screen.queryByRole('button', { name: 'Remove date' })).toBeNull();
    await press('Date (optional), Choose a date');
    expect(toIsoDate(mockPicker!.minimumDate!)).toBe('2026-12-10');
    await choose(2026, 12, 14);
    await press('Save');

    await press(/Birthday gift.*For 14 Dec 2026.*60 €/);
    await press('Edit');
    await press('Remove date');
    expect(screen.getByRole('button', { name: 'Date (optional), Choose a date' })).toBeTruthy();
    await press('Save');
    expect(await screen.findByText('Set aside until you pay it or cancel it')).toBeTruthy();
    const { dueDate } = (await listPockets(mockDb)).at(-1)!;
    expect(dueDate).toBeNull();
  });

  it('FR-010: keeps a date that has passed, and the calendar opens today', async () => {
    const fields = { name: 'Birthday gift', amountCents: 6000, dueDate: '2026-12-11' };
    await createBudget(mockDb, fields);
    const { id } = (await listPockets(mockDb)).at(-1)!;
    setToday('2026-12-15');
    await open(`/budgets/${id}/edit`);
    await press('Date (optional), 11 Dec 2026');
    expect(toIsoDate(mockPicker!.value)).toBe('2026-12-15');
    // Opening the calendar does not choose another date.
    expect(screen.getByRole('button', { name: 'Date (optional), 11 Dec 2026' })).toBeTruthy();
    await choose(2026, 12, 12);
    await press('Save');
    expect(await screen.findByText('Choose today or a later date.')).toBeTruthy();
    await choose(2026, 12, 11);
    await type('Name', 'Book');
    await press('Save');
    await waitFor(async () =>
      expect((await listPockets(mockDb)).at(-1)).toMatchObject({
        name: 'Book',
        dueDate: '2026-12-11',
      }),
    );
    expect(await screen.findByRole('button', { name: 'Pay' })).toBeTruthy();
  });

  it('paying a budget that was the first screen opens the pockets', async () => {
    await open(`/budgets/${await seedBudget()}`);
    await press('Pay');
    await press('Leisure', 'radio');
    await press('Pay');
    expect(await screen.findByText(/No budgets/)).toBeTruthy();
    expect(screen).toHavePathname('/pockets');
  });

  it.each(['Pay', 'Cancel budget'])(
    'opened from the first screen, "%s" goes back to it and leaves nothing behind',
    async (action) => {
      await createBudget(mockDb, {
        name: 'Birthday gift',
        amountCents: 6000,
        dueDate: '2026-12-14',
      });
      await open();
      await press(/Birthday gift.*14 Dec.*60 €/);
      await press(action);
      if (action === 'Pay') {
        await press('Leisure', 'radio');
        await press('Pay');
      } else {
        await answer('Cancel budget');
      }
      expect(await screen.findByText('Add movement')).toBeTruthy();
      expect(screen).toHavePathname('/');
      expect(router.canGoBack()).toBe(false);
      expect(screen.queryByText('Upcoming payments')).toBeNull();
    },
  );
});
