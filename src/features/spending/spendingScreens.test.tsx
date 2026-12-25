/**
 * Spending by category end to end: the real routes and real SQLite. Only the native pieces are
 * replaced. The example of the spec: salary of 4 Dec, rent 700 € paid on 5 Dec, groceries 120 €,
 * dinner 60 € with a refund of 30 €, and a train of 450 € paid from the pocket "Travel".
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import RootLayout from '@/app/_layout';
import Index from '@/app/index';
import EditMovement from '@/app/movements/[id]';
import NewMovement from '@/app/movements/new';
import Spending from '@/app/spending';
import type { Db } from '@/data/db';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listPockets } from '@/data/pockets';
import type { Category } from '@/domain/types';

import { createStartedDb, setToday } from '../cycle/testing';
import { recordMovement, type NewMovement as Input } from '../movements/movementUseCases';
import { createPocket, recordMove } from '../savings/savingsUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));

beforeEach(async () => {
  setToday('2026-12-10');
  mockDb = await createStartedDb('2026-11-20');
});
afterEach(() => jest.useRealTimers());

const record = (
  kind: Input['kind'],
  amountCents: number,
  category: Category | null = null,
  extra: Partial<Input> = {},
) =>
  recordMovement(mockDb, { kind, amountCents, category, date: '2026-12-08', note: '', ...extra });

async function seedExample() {
  await insertFixedExpense(mockDb, {
    name: 'Rent',
    amountCents: 70000,
    frequency: 'monthly',
    nextDate: '2026-12-05',
    paymentDay: 5,
    category: 'housing',
    active: true,
  });
  await record('salary', 200000, null, { date: '2026-12-04' });
  await createPocket(mockDb, 'Travel');
  const travel = (await listPockets(mockDb)).at(-1)!.id;
  const move = { pocketId: travel, direction: 'in' as const, amountCents: 60000, note: null };
  await recordMove(mockDb, { ...move, date: '2026-12-04' });
  await record('expense', 12000, 'groceries');
  await record('expense', 6000, 'eating_out', { note: 'Dinner' });
  await record('refund', 3000, 'eating_out');
  await record('expense', 45000, 'transport', { fromPocketId: travel });
}

const open = (initialUrl = '/spending') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      spending: Spending,
      'movements/new': NewMovement,
      'movements/[id]': EditMovement,
    },
    { initialUrl },
  );

const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));

/** Every amount with its name before it, from top to bottom. */
async function shown() {
  await screen.findByText(/^Spent since/);
  return screen.getAllByText(/€$|^[A-Z][a-z ]+$/).map(({ props }) => props.children as string);
}
const barWidth = (category: Category) =>
  StyleSheet.flatten(screen.getByTestId(`bar-${category}`).props.style).width;

describe('spending by category', () => {
  it('US1, R14, R22, R26: opens from the first screen, the largest first, with the total', async () => {
    await seedExample();
    await open('/');
    await press('Spending');

    expect(await screen.findByText('Spent since 4 Dec 2026, fixed costs included')).toBeTruthy();
    const texts = await shown();
    expect(texts.slice(texts.indexOf('1,300 €'))).toEqual([
      '1,300 €',
      ...['Housing', '700 €', 'Transport', '450 €', 'Groceries', '120 €', 'Eating out', '30 €'],
    ]);
  });

  it('US1: the bars are in proportion to the largest', async () => {
    await seedExample();
    await open();
    await shown();
    expect(barWidth('housing')).toBe('100%');
    expect(parseFloat(barWidth('transport') as string)).toBeCloseTo(64.29, 1);
    expect(screen.queryByTestId('bar-leisure')).toBeNull();
    expect(screen.queryByText('Leisure')).toBeNull();
  });

  it('FR-009: an expense recorded later changes the list', async () => {
    await seedExample();
    await open('/');
    await press('Add movement');
    await fireEvent.changeText(await screen.findByLabelText('Amount'), '400');
    await press('Groceries', 'radio');
    await press('Save');
    await press('Spending');
    const texts = await shown();
    expect(texts.indexOf('520 €')).toBeGreaterThan(-1);
    expect(texts.indexOf('520 €')).toBeLessThan(texts.indexOf('450 €'));
    expect(screen.getByText('1,700 €')).toBeTruthy();
  });

  it('FR-009: correcting the category of an old expense changes the list', async () => {
    await seedExample();
    await open('/');
    await press('Spending');
    expect((await shown()).slice(-2)).toEqual(['Eating out', '30 €']);

    await act(async () => router.back());
    await press(/^Expense · Eating out/);
    await press('Leisure', 'radio');
    await press('Save');
    await press('Spending');

    // The refund stays in Eating out.
    expect((await shown()).slice(-4)).toEqual(['Leisure', '60 €', 'Eating out', '−30 €']);
    expect(screen.getByText('1,300 €')).toBeTruthy();
  });

  it('a tiny category still has a visible bar', async () => {
    await seedExample();
    await record('expense', 1, 'health');
    await open();
    await shown();
    const { minWidth } = StyleSheet.flatten(screen.getByTestId('bar-health').props.style);
    expect(minWidth).toBeGreaterThanOrEqual(4);
  });

  it('US2: a category that was paid back in full disappears', async () => {
    await seedExample();
    await record('refund', 3000, 'eating_out');
    await open();
    expect(await screen.findByText('1,270 €')).toBeTruthy();
    expect(screen.queryByText('Eating out')).toBeNull();
  });

  it('US2, R14: a refund of the previous cycle is below 0, last and without a bar', async () => {
    await seedExample();
    await record('refund', 2500, 'health');
    await open();
    expect((await shown()).slice(-2)).toEqual(['Health', '−25 €']);
    expect(screen.getByText('1,275 €')).toBeTruthy();
    expect(screen.queryByTestId('bar-health')).toBeNull();
  });

  it('R17: a fixed cost that is not paid yet does not count', async () => {
    setToday('2026-12-04');
    await insertFixedExpense(mockDb, {
      name: 'Rent',
      amountCents: 70000,
      frequency: 'monthly',
      nextDate: '2026-12-05',
      paymentDay: 5,
      category: 'housing',
      active: true,
    });
    await record('salary', 200000, null, { date: '2026-12-04' });
    await open();
    expect(await screen.findByText('Nothing spent yet')).toBeTruthy();
    expect(screen.getByText('0 €')).toBeTruthy();
  });

  it('a new salary starts again', async () => {
    await seedExample();
    await record('salary', 200000, null, { date: '2026-12-10' });
    await open();
    expect(await screen.findByText('Spent since 10 Dec 2026, fixed costs included')).toBeTruthy();
    expect(screen.getByText('Nothing spent yet')).toBeTruthy();
  });

  it('before the first salary it counts since the start date', async () => {
    await record('expense', 1000, 'leisure', { date: '2026-11-20' });
    await open();
    expect(await screen.findByText('Spent since 20 Nov 2026, fixed costs included')).toBeTruthy();
    expect(screen.getByText('Leisure')).toBeTruthy();
  });
});
