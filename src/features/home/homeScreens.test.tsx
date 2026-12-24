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
import Index from '@/app/index';
import EditMovement from '@/app/movements/[id]';
import AllMovements from '@/app/movements/index';
import NewMovement from '@/app/movements/new';
import EditPayment from '@/app/movements/payment/[id]';
import type { Db } from '@/data/db';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listPockets } from '@/data/pockets';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { colors } from '../colors';
import { setToday } from '../cycle/testing';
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
  mockDb = await createMigratedDb();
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
