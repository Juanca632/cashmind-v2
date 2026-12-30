/**
 * The first screen end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and Android's alert.
 * Salary 2,000 €, savings 20 % and rent 900 €, unless a test says otherwise.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, StyleSheet, type AlertButton } from 'react-native';

import RootLayout from '@/app/_layout';
import BudgetRoute from '@/app/budgets/[id]/index';
import Index from '@/app/index';
import EditMovement from '@/app/movements/[id]';
import AllMovements from '@/app/movements/index';
import NewMovement from '@/app/movements/new';
import EditPayment from '@/app/movements/payment/[id]';
import EditFixedCost from '@/app/plan/fixed/[id]';
import type { Db } from '@/data/db';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listPockets } from '@/data/pockets';

import { createBudget } from '../budgets/budgetUseCases';
import { colors } from '../colors';
import { createStartedDb, setToday } from '../cycle/testing';
import { recordMovement, type NewMovement as Input } from '../movements/movementUseCases';
import { saveSavingsPercent } from '../plan/planUseCases';
import { createPocket, recordMove } from '../savings/savingsUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));

const alert = jest.spyOn(Alert, 'alert');

beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createStartedDb();
  alert.mockReset();
  await saveSavingsPercent(mockDb, 20);
});
afterEach(() => jest.useRealTimers());

const seedRent = (nextDate = '2027-01-05') =>
  insertFixedExpense(mockDb, {
    name: 'Rent',
    amountCents: 90000,
    frequency: 'monthly',
    nextDate,
    paymentDay: 5,
    category: 'housing',
    active: true,
  });

const record = (kind: Input['kind'], amountCents: number, date = '2026-12-10', note = '') =>
  recordMovement(mockDb, {
    kind,
    amountCents,
    date,
    note,
    category: kind === 'expense' ? 'eating_out' : null,
  });

async function save(amountCents: number) {
  await createPocket(mockDb, 'Livret A');
  const pocketId = (await listPockets(mockDb)).at(-1)!.id;
  await recordMove(mockDb, {
    pocketId,
    direction: 'in',
    amountCents,
    date: '2026-12-10',
    note: null,
  });
}

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      'movements/index': AllMovements,
      'movements/new': NewMovement,
      'movements/[id]': EditMovement,
      'movements/payment/[id]': EditPayment,
      'plan/fixed/[id]': EditFixedCost,
      'budgets/[id]/index': BudgetRoute,
    },
    { initialUrl },
  );

const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);

/** Can spend, as text and color, once the screen has loaded. */
async function canSpend() {
  await screen.findByText('You can spend');
  const { children, style } = screen.getByTestId('can-spend').props;
  return { text: children, red: StyleSheet.flatten(style).color === colors.danger };
}

describe('the three numbers', () => {
  it('US1, R15: balance, can spend (the biggest) and still to save', async () => {
    await seedRent();
    await record('salary', 200000);
    await open();

    expect(await canSpend()).toEqual({ text: '700 €', red: false });
    expect(screen.getByText('Balance 2,000 €')).toBeTruthy();
    expect(screen.getByText('400 € still to save this cycle')).toBeTruthy();

    const size = (text: string) =>
      StyleSheet.flatten(screen.getByText(text).props.style).fontSize as number;
    expect(size('700 €')).toBeGreaterThan(2 * size('Balance 2,000 €'));
    expect(size('700 €')).toBeGreaterThan(2 * size('400 € still to save this cycle'));
  });

  it('R7: an expense recorded from here lowers what I can spend', async () => {
    await seedRent();
    await record('salary', 200000);
    await open();
    await press('Add movement');
    await type('Amount', '30');
    await press('Eating out', 'radio');
    await press('Save');

    expect(await screen.findByText('Balance 1,970 €')).toBeTruthy();
    expect((await canSpend()).text).toBe('670 €');
  });

  it('R11: saving does not change what I can spend, and "Done" frees the rest', async () => {
    await seedRent();
    await record('salary', 200000);
    await save(25000);
    await open();
    expect((await canSpend()).text).toBe('700 €');
    expect(screen.getByText('150 € still to save this cycle')).toBeTruthy();

    await press('Done for this cycle');

    expect(await screen.findByText('0 € still to save this cycle')).toBeTruthy();
    expect((await canSpend()).text).toBe('850 €');
    expect(screen.queryByText('Done for this cycle')).toBeNull();
  });

  it('FR-005: before the first salary it says nothing about saving', async () => {
    await record('other_income', 5000);
    await open();
    expect((await canSpend()).text).toBe('50 €');
    expect(screen.queryByText(/save/)).toBeNull();
    expect(screen.queryByText('Done for this cycle')).toBeNull();
  });
});

describe('warnings', () => {
  const WARNING = 'Your salary does not cover your fixed costs';

  it('US2: a negative can spend is red and keeps its sign', async () => {
    await seedRent();
    await record('salary', 200000);
    await record('expense', 75000);
    await open();
    expect(await canSpend()).toEqual({ text: '−50 €', red: true });
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  it('R24: warns while the salary does not cover the fixed costs', async () => {
    await seedRent();
    await record('salary', 80000);
    await open();
    expect(await canSpend()).toEqual({ text: '−100 €', red: true });
    expect(screen.getByText(WARNING)).toBeTruthy();
  });

  it('FR-007: warns even when money from before keeps can spend above 0', async () => {
    await record('other_income', 15000, '2026-12-01');
    await seedRent();
    await record('salary', 80000);
    await open();
    expect(await canSpend()).toEqual({ text: '50 €', red: false });
    expect(screen.getByText(WARNING)).toBeTruthy();
  });

  it('R24: a capped goal leaves 0 €, without red or a warning', async () => {
    await seedRent();
    await record('salary', 110000);
    await open();
    expect(await canSpend()).toEqual({ text: '0 €', red: false });
    expect(screen.getByText('200 € still to save this cycle')).toBeTruthy();
    expect(screen.queryByText(WARNING)).toBeNull();
  });
});

describe('the movements', () => {
  it('US3: only those of this cycle; "All movements" has the rest', async () => {
    await record('salary', 200000, '2026-11-25', 'November');
    await record('expense', 1000, '2026-12-07', 'Day before');
    await record('salary', 200000, '2026-12-08', 'December');
    await record('expense', 2000, '2026-12-09', 'Day after');
    await open();

    expect(await screen.findByText('Day after')).toBeTruthy();
    expect(screen.getByText('December')).toBeTruthy();
    expect(screen.queryByText('Day before')).toBeNull();
    expect(screen.queryByText('November')).toBeNull();

    await press('All movements');
    expect(await screen.findByText('Day before')).toBeTruthy();
    expect(screen.getByText('November')).toBeTruthy();
  });

  it('before the first salary it shows them all', async () => {
    await record('expense', 1000, '2026-01-07', 'Long ago');
    await open();
    expect(await screen.findByText('Long ago')).toBeTruthy();
  });

  it('a payment of a previous cycle goes back to "All movements" when it is saved', async () => {
    await seedRent('2026-12-05');
    await record('salary', 200000, '2026-12-08');
    await open();
    await screen.findByText('You can spend');
    expect(screen.queryByText('Rent')).toBeNull();

    await press('All movements');
    await press(/^Rent/);
    await type('Amount', '890');
    await press('Save');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Continue')!.onPress!());

    expect(await screen.findByText('−890 €')).toBeTruthy();
    // The first screen, behind it, is up to date.
    await act(async () => router.back());
    expect(await screen.findByText('Balance 1,110 €')).toBeTruthy();
  });
});

/** The example of R20: 700 € to spend since 25 Nov, 400 € still to save, and it is 8 Dec. */
describe('the pace', () => {
  beforeEach(async () => {
    setToday('2026-12-08');
    await seedRent();
  });

  const salary = () => record('salary', 200000, '2026-11-25');
  const spend = (cents: number, date = '2026-12-01') => record('expense', cents, date);
  const chart = () => screen.findByRole('image');
  const dot = () => StyleSheet.flatten(screen.getByTestId('pace-dot').props.style).backgroundColor;

  it('US1, R20: 390 € of 700 € on day 14 is too fast, ~19 € a day', async () => {
    await salary();
    await spend(39000);
    await open();
    expect(await screen.findByText("You're going fast")).toBeTruthy();
    expect(screen.getByText('You can spend ~19 € a day until 25 Dec')).toBeTruthy();
    expect(dot()).toBe(colors.goingFast);
  });

  it('US1: a refund of 60 € makes it only a little fast', async () => {
    await salary();
    await spend(39000);
    await recordMovement(mockDb, {
      kind: 'refund',
      amountCents: 6000,
      date: '2026-12-08',
      note: '',
      category: 'eating_out',
    });
    await open();
    expect(await screen.findByText('A little fast')).toBeTruthy();
    expect(screen.getByText('You can spend ~23 € a day until 25 Dec')).toBeTruthy();
    expect(dot()).toBe(colors.aLittleFast);
  });

  it('US1: "Done for this cycle" moves the line: on track, ~44 € a day', async () => {
    await salary();
    await spend(39000);
    await open();
    await press('Done for this cycle');
    expect(await screen.findByText('On track')).toBeTruthy();
    expect(screen.getByText('You can spend ~44 € a day until 25 Dec')).toBeTruthy();
    expect(dot()).toBe(colors.onTrack);
  });

  it('US1: moving money to savings while something is pending changes nothing', async () => {
    await salary();
    await spend(39000);
    await createPocket(mockDb, 'Livret A');
    const pocketId = (await listPockets(mockDb)).at(-1)!.id;
    const move = { pocketId, direction: 'in' as const, amountCents: 25000, note: null };
    await recordMove(mockDb, { ...move, date: '2026-12-08' });
    await open();
    expect(await screen.findByText('You can spend ~19 € a day until 25 Dec')).toBeTruthy();
  });

  it('US2, FR-008: the chart has both dates, the end of the line and a text', async () => {
    await salary();
    await spend(39000);
    await open();
    expect((await chart()).props.accessibilityLabel).toBe(
      'Spending from 25 Nov to 8 Dec: 390 €. At a steady pace: 326.67 € today, 700 € on 25 Dec.',
    );
    expect(screen.getByText('25 Nov')).toBeTruthy();
    expect(screen.getByText('25 Dec · 700 €')).toBeTruthy();
  });

  it('US2: the chart changes after recording an expense', async () => {
    await salary();
    await open();
    const before = (await screen.findByTestId('pace-spent')).props.d;
    await press('Add movement');
    await type('Amount', '30');
    await press('Eating out', 'radio');
    await press('Save');
    await screen.findByText('Balance 1,970 €');
    expect(screen.getByTestId('pace-spent').props.d).not.toBe(before);
  });

  it('US3: over the plan is red, without an amount per day', async () => {
    await salary();
    await spend(75000);
    await open();
    expect(await screen.findByText("You're over your plan")).toBeTruthy();
    expect(dot()).toBe(colors.goingFast);
    expect(screen.queryByText(/a day|Nothing left/)).toBeNull();
  });

  it('US3: with 0 € left it says so', async () => {
    await salary();
    await spend(70000);
    await open();
    expect(await screen.findByText('Nothing left to spend until 25 Dec')).toBeTruthy();
  });

  it('the day before the estimated date it is what I can spend today', async () => {
    setToday('2026-12-24');
    await salary();
    await spend(66000);
    await open();
    expect(await screen.findByText('You can spend ~40 € today')).toBeTruthy();
  });

  it.each([
    { cents: 65000, status: 'On track', color: colors.onTrack },
    { cents: 80000, status: "You're over your plan", color: colors.goingFast },
  ])('US3: late, having spent $cents cents: $status', async ({ cents, status, color }) => {
    setToday('2026-12-28');
    await salary();
    await spend(cents);
    await open();
    expect(await screen.findByText("Your salary hasn't arrived yet")).toBeTruthy();
    expect(screen.getByText(status)).toBeTruthy();
    expect(dot()).toBe(color);
    expect(screen.queryByText(/a day/)).toBeNull();
    // The line goes on flat until today.
    expect(screen.getByText('28 Dec · 700 €')).toBeTruthy();
    expect((await chart()).props.accessibilityLabel).toMatch(
      /^Spending from 25 Nov to 28 Dec: .+ At a steady pace: 700 € on 25 Dec\.$/,
    );
  });

  it('US3: a new salary starts the chart again', async () => {
    setToday('2026-12-28');
    await salary();
    await spend(65000);
    await record('salary', 200000, '2026-12-28');
    await open();
    expect((await chart()).props.accessibilityLabel).toMatch(
      /^Spending from 28 Dec to 28 Dec: 0 €\./,
    );
    expect(screen.queryByText("Your salary hasn't arrived yet")).toBeNull();
  });

  it('FR-011: there is none before the first salary', async () => {
    await spend(1000);
    await open();
    await canSpend();
    expect(screen.queryByTestId('pace-dot')).toBeNull();
    expect(screen.queryByRole('image')).toBeNull();
  });
});

describe('upcoming payments (R29)', () => {
  const seedCost = (name: string, amountCents: number, nextDate: string) =>
    insertFixedExpense(mockDb, {
      name,
      amountCents,
      frequency: 'monthly',
      nextDate,
      paymentDay: Number(nextDate.slice(8)),
      category: 'housing',
      active: true,
    });
  /** The rows of the section, from top to bottom. */
  const rows = async () => {
    await screen.findByText('You can spend');
    return screen
      .queryAllByRole('button', { name: /Jan|Today|Overdue/ })
      .map((row) => row.props.accessibilityLabel ?? textOf(row));
  };
  const textOf = (row: ReturnType<typeof screen.getByRole>): string =>
    row.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join(' ');

  beforeEach(async () => {
    setToday('2026-12-30');
    await record('salary', 200000, '2026-12-25');
    await seedCost('Phone', 20000, '2027-01-12');
    await seedCost('Rent', 70000, '2027-01-05');
  });
  const seedGift = () =>
    createBudget(mockDb, { name: 'Birthday gift', amountCents: 6000, dueDate: '2027-01-03' });

  it('US1, US2: the gift, the rent and the phone, without tapping', async () => {
    await seedGift();
    await createBudget(mockDb, { name: 'Some day', amountCents: 100, dueDate: null });
    await open();
    expect(await rows()).toEqual([
      'Birthday gift 3 Jan 60 €',
      'Rent 5 Jan 700 €',
      'Phone 12 Jan 200 €',
    ]);
    expect(screen.queryByRole('button', { name: /Show/ })).toBeNull();
  });

  it('FR-005: the section does not appear without payments', async () => {
    setToday('2026-12-20');
    await open();
    expect(await rows()).toEqual([]);
    expect(screen.queryByText('Upcoming payments')).toBeNull();
  });

  it('FR-004: shows three, and all of them when I ask', async () => {
    await seedGift();
    await seedCost('Gym', 3000, '2027-01-13');
    await open();
    expect(await rows()).toHaveLength(3);
    await press('Show all 4');
    expect((await rows()).at(-1)).toBe('Gym 13 Jan 30 €');
    await press('Show fewer');
    expect(await rows()).toHaveLength(3);
  });

  it('US3: today, and then overdue with words and in red', async () => {
    await seedGift();
    setToday('2027-01-03');
    await open();
    expect((await rows())[0]).toBe('Birthday gift Today 60 €');
    await screen.unmount();

    setToday('2027-01-04');
    await open();
    expect((await rows())[0]).toBe('Birthday gift Overdue · 3 Jan 2027 60 €');
    const { style } = screen.getByText('Overdue · 3 Jan 2027').props;
    expect(StyleSheet.flatten(style).color).toBe(colors.danger);
  });

  it('FR-006: a payment opens its fixed cost or its budget', async () => {
    await seedGift();
    await open();
    await press(/Rent/);
    expect((await screen.findByLabelText('Name')).props.value).toBe('Rent');
    await type('Amount', '710');
    await press('Save');
    // Back where it was opened, not in the plan.
    expect(await screen.findByRole('button', { name: /Rent.*5 Jan.*710 €/ })).toBeTruthy();
    expect(router.canGoBack()).toBe(false);
    await press(/Birthday gift.*3 Jan/);
    expect(await screen.findByRole('button', { name: 'Pay' })).toBeTruthy();
    expect(screen.getByText(/^For 3 Jan 2027\./)).toBeTruthy();
  });
});
