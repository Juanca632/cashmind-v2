/**
 * The first run end to end: the real routes and real SQLite. Only the native pieces are replaced:
 * the database connection, the date dialog and Android's alert.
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
import Opening from '@/app/opening';
import NewFixedCost from '@/app/plan/fixed/new';
import PlanRoute from '@/app/plan/index';
import PocketRoute from '@/app/savings/[id]/index';
import Setup from '@/app/setup';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { listPlanVersions } from '@/data/planVersions';
import { getSettings } from '@/data/settings';
import { insertFixedExpense } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { balances, setToday } from '../cycle/testing';
import { recordMovement } from '../movements/movementUseCases';
import { closeSavingsPocket } from '../savings/savingsUseCases';
import { saveStart } from './startUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));
interface PickerProps {
  value: Date;
  minimumDate?: Date;
  maximumDate?: Date;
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

beforeEach(async () => {
  setToday('2026-12-15');
  mockDb = await createMigratedDb();
  mockPicker = null;
  alert.mockReset();
});
afterEach(() => jest.useRealTimers());

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      setup: Setup,
      opening: Opening,
      'movements/index': AllMovements,
      'movements/new': NewMovement,
      'movements/[id]': EditMovement,
      'plan/index': PlanRoute,
      'plan/fixed/new': NewFixedCost,
      'savings/[id]/index': PocketRoute,
    },
    { initialUrl },
  );

const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
const pick = (day: number, month = 11) =>
  act(async () => mockPicker!.onValueChange({}, new Date(2026, month, day, 0, 10)));

/** Presses a button of the last alert. */
async function answer(text: string) {
  await waitFor(() => expect(alert).toHaveBeenCalled());
  const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)!.onPress!());
}

/** The example of the spec, already saved. */
const start = () =>
  saveStart(mockDb, '2026-12-04', {
    accountCents: 50000,
    pockets: [{ pocketId: null, name: 'Livret A', amountCents: 60000 }],
  });

describe('the setup', () => {
  it('US1: saves what I had, then the plan, then the first screen', async () => {
    await open();
    expect(await screen.findByText('Start with your real money')).toBeTruthy();
    expect(screen).toHavePathname('/setup');

    await press(/^Start date/);
    expect(mockPicker!.maximumDate!.getDate()).toBe(15);
    await pick(4);
    await type('Account', '500');
    await press('Add savings pocket');
    await type('Name of pocket 1', 'Livret A');
    await type('Amount of pocket 1', '600');
    expect(await screen.findByText('Total: 1,100 €')).toBeTruthy();
    await press('Save and set up my plan');

    expect(await screen.findByText(/first payment since 4 Dec 2026/)).toBeTruthy();
    expect(screen).toHavePathname('/plan');
    // Going back ends at home; it does not close the app.
    expect(router.canGoBack()).toBe(true);
    await press('Continue');
    expect(await screen.findByText('Balance 1,100 €')).toBeTruthy();
    expect(screen.getByTestId('can-spend')).toHaveTextContent('500 €');
    expect(screen.getByText(/Record everything since 4 Dec 2026/)).toBeTruthy();
    expect(screen).toHavePathname('/');
    expect(screen.queryByText('Start with your real money')).toBeNull();
  });

  it('says what is wrong, keeps what I typed and saves nothing', async () => {
    await open();
    await type('Account', '-5');
    await press('Add savings pocket');
    await press('Save and set up my plan');

    expect(await screen.findByText('Choose a date.')).toBeTruthy();
    expect(screen.getByText('Enter a name.')).toBeTruthy();
    expect(screen.getByText('Not saved: check the fields marked in red.')).toBeTruthy();
    expect(screen.getAllByText(/Enter an amount, 0 or more/)).toHaveLength(2);
    expect(screen.getByLabelText('Account').props.value).toBe('-5');
    expect((await getSettings(mockDb)).startDate).toBeNull();

    await press('Remove pocket');
    expect(screen.queryByLabelText('Name of pocket 1')).toBeNull();
  });

  it('FR-001: a link to another screen leads to the setup too', async () => {
    await open('/movements/new');
    expect(await screen.findByText('Start with your real money')).toBeTruthy();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });

  it('is not shown again once it is saved', async () => {
    await start();
    await open();
    expect(await screen.findByText('Add movement')).toBeTruthy();
    expect(screen).toHavePathname('/');
  });
});

describe('the current cycle', () => {
  it('US2: the reminder and the notice go away with the first salary', async () => {
    await start();
    await open();
    expect(await screen.findByText(/Record everything since/)).toBeTruthy();
    await press('Add movement');
    await press('Salary', 'radio');
    await type('Amount', '2000');
    await press('Save');

    await waitFor(() => expect(screen.queryByText(/Record everything since/)).toBeNull());
    await press('Plan');
    expect(await screen.findByText(/No fixed costs yet/)).toBeTruthy();
    expect(screen.queryByText(/first payment since/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('R18: a movement cannot be dated before the start date', async () => {
    await start();
    await open('/movements/new');
    await type('Amount', '30');
    await press('Transport', 'radio');
    await press(/^Date/);
    expect(mockPicker!.minimumDate!.getDate()).toBe(4);
    await pick(3);
    await press('Save');

    expect(await screen.findByText(/The first date is 4 Dec 2026/)).toBeTruthy();
    expect(await listMovements(mockDb)).toHaveLength(2);
  });

  it('R18: nor the next payment of a fixed cost', async () => {
    await start();
    await open('/plan/fixed/new');
    await type('Name', 'Rent');
    await type('Amount', '900');
    await press('Housing', 'radio');
    await press(/^Next payment/);
    expect(mockPicker!.minimumDate!.getDate()).toBe(4);
    await pick(3);
    await press('Save');
    expect(await screen.findByText(/The first date is 4 Dec 2026/)).toBeTruthy();
  });
});

describe('correcting the opening balances', () => {
  it('US3: from "All movements", says the effect and saves it', async () => {
    await start();
    await open('/movements');
    await press('Opening balances');
    expect((await screen.findByLabelText('Account')).props.value).toBe('500');
    await type('Account', '520');
    await press('Add savings pocket');
    await type('Name of pocket 2', 'Travel');
    await type('Amount of pocket 2', '300');
    await press('Save');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toBe(
      'This change modifies your current balance by +320 € and your free balance by +20 €. Continue?',
    );
    await answer('Cancel');
    expect((await balances(mockDb)).total).toBe(110000);
    await press('Save');
    await answer('Continue');

    expect(await screen.findByText('Travel')).toBeTruthy();
    expect(screen).toHavePathname('/movements');
    expect((await balances(mockDb)).total).toBe(142000);
  });

  it('an opening balance in a list opens this form, and cannot be deleted', async () => {
    await start();
    const pocket = (await listPockets(mockDb)).at(-1)!;
    await open(`/savings/${pocket.id}`);
    await press(/^Opening balance/);

    expect((await screen.findByLabelText('Livret A')).props.value).toBe('600');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('R10: a closed pocket is shown but cannot be changed', async () => {
    await start();
    await closeSavingsPocket(mockDb, (await listPockets(mockDb)).at(-1)!.id);
    await open('/opening');
    expect(await screen.findByText('In Livret A (€), closed')).toBeTruthy();
    expect(screen.getByLabelText('Livret A').props.editable).toBe(false);
  });

  it('says why a pocket cannot have less', async () => {
    await start();
    const pocketId = (await listPockets(mockDb)).at(-1)!.id;
    await recordMovement(mockDb, {
      kind: 'expense',
      amountCents: 40000,
      date: '2026-12-10',
      category: 'transport',
      note: null,
      fromPocketId: pocketId,
    });
    await open('/opening');
    await type('Livret A', '300');
    await press('Save');

    expect(await screen.findByText(/Livret A would be 100 € short/)).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });
});

it('the error of a removed pocket does not move to the next one', async () => {
  await open();
  await press('Add savings pocket');
  await press('Add savings pocket');
  await type('Name of pocket 2', 'Travel');
  await type('Amount of pocket 2', '5');
  await press('Save and set up my plan');
  expect(await screen.findByText('Enter a name.')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Remove pocket' })[0]);

  await waitFor(() => expect(screen.queryByText('Enter a name.')).toBeNull());
  expect(screen.getByLabelText('Name of pocket 1').props.value).toBe('Travel');
});

describe('the savings % during the setup', () => {
  it('"Continue" saves what I typed', async () => {
    await start();
    await open('/plan');
    await type('Savings %', '20');
    await press('Continue');
    await screen.findByText('Add movement');
    expect((await listPlanVersions(mockDb)).at(-1)!.savingsPercent).toBe(20);
  });

  it('"Continue" says what is wrong and stays', async () => {
    await start();
    await open('/plan');
    await type('Savings %', '120');
    await press('Continue');
    await waitFor(() =>
      expect(alert.mock.calls[0]).toEqual([
        'Your savings % is not saved',
        'Enter a whole number from 0 to 100.',
      ]),
    );
    expect(screen).toHavePathname('/plan');
    expect(await listPlanVersions(mockDb)).toEqual([]);
  });
});

describe('data from before the setup', () => {
  const seed = () =>
    recordMovement(mockDb, {
      kind: 'salary',
      amountCents: 200000,
      date: '2026-12-02',
      category: null,
      note: null,
    });

  it('US4: starting from zero asks first, and then the setup is empty', async () => {
    await seed();
    await open();
    await press('Start from zero');
    await answer('Cancel');
    expect(await listMovements(mockDb)).toHaveLength(1);

    await press('Start from zero');
    await answer('Delete everything');
    expect(await screen.findByText('Start with your real money')).toBeTruthy();
    expect(await listMovements(mockDb)).toEqual([]);
  });

  it('US4: from zero to the first screen, with a savings % typed and not saved', async () => {
    await seed();
    await open();
    await press('Start from zero');
    await answer('Delete everything');
    await press(/^Start date/);
    await pick(4);
    await type('Account', '500');
    await press('Save and set up my plan');
    await type('Savings %', '20');
    // A real save takes long enough for the screen to show that it is busy.
    let release = () => {};
    const waiting = new Promise<void>((resolve) => (release = resolve));
    const transaction = mockDb.withTransactionAsync.bind(mockDb);
    mockDb.withTransactionAsync = async (task) => {
      await waiting;
      await transaction(task);
    };
    await press('Continue');
    await act(async () => release());

    expect(await screen.findByText('Add movement')).toBeTruthy();
    expect(screen).toHavePathname('/');
    expect((await listPlanVersions(mockDb)).at(-1)!.savingsPercent).toBe(20);
  });

  it('US4: keeping it, the start date is limited to my first movement', async () => {
    await seed();
    await open();
    await press('Keep my data');
    await press(/^Start date/);
    expect(mockPicker!.maximumDate!.getDate()).toBe(2);
    await pick(3);
    await type('Account', '0');
    await press('Save and set up my plan');
    expect(await screen.findByText(/later than your first movement, 2 Dec 2026/)).toBeTruthy();
    expect(await listMovements(mockDb)).toHaveLength(1);
  });

  it('US4: the calendar opens on a day that can be chosen', async () => {
    await seed();
    await open();
    await press('Keep my data');
    await press(/^Start date/);
    expect(mockPicker!.value.getDate()).toBe(2);
    // iOS says nothing when I tap the day that is already marked.
    expect(screen.getByRole('button', { name: 'Start date, 2 Dec 2026' })).toBeTruthy();
  });

  it('R17: nothing is paid until I choose; then, only since the start date', async () => {
    await insertFixedExpense(mockDb, {
      name: 'Rent',
      amountCents: 90000,
      frequency: 'monthly',
      nextDate: '2026-11-06',
      paymentDay: 6,
      category: 'housing',
      active: true,
    });
    await open();
    await screen.findByText('You already have data');
    expect(await listFixedPayments(mockDb)).toEqual([]);

    await press('Keep my data');
    await press(/^Start date/);
    await pick(4);
    await type('Account', '500');
    await press('Save and set up my plan');
    expect(await screen.findByText('Next payment: 6 Jan 2027')).toBeTruthy();
    expect((await listFixedPayments(mockDb)).map(({ date }) => date)).toEqual(['2026-12-06']);
  });
});
