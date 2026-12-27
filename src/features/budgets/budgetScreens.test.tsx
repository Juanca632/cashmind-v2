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
import { recordMovement } from '../movements/movementUseCases';
import { addFixedCost, saveSavingsPercent } from '../plan/planUseCases';
import { cancelBudget, createBudget, loadBudgetPayment, payBudget } from './budgetUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));

const alert = jest.spyOn(Alert, 'alert');

/** The base example of the rules: can spend 700 €, 1,100 € free. */
beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createStartedDb();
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
  await createBudget(mockDb, { name, amountCents });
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
