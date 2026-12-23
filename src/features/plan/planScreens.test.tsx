/**
 * The plan screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection, the date dialog and Android's alert.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, type AlertButton } from 'react-native';

import RootLayout from '@/app/_layout';
import Index from '@/app/index';
import EditFixedCost from '@/app/plan/fixed/[id]';
import NewFixedCost from '@/app/plan/fixed/new';
import PlanRoute from '@/app/plan/index';
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listPlanVersions } from '@/data/planVersions';
import { createMigratedDb } from '@/data/testing/nodeDb';

import { recordMovement } from '../movements/movementUseCases';
import { addFixedCost, cancelFixedCost, saveSavingsPercent } from './planUseCases';

let mockDb: Db;
jest.mock('@/data/useDb', () => ({ useDb: () => mockDb }));
jest.mock('expo-sqlite', () => ({
  SQLiteProvider: ({ children }: { children: React.ReactNode }) => children,
}));

/** The props of the open date dialog. */
let mockPicker: { maximumDate?: Date; onValueChange: (event: unknown, date: Date) => void } | null;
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

const open = (initialUrl = '/plan') =>
  renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      'plan/index': PlanRoute,
      'plan/fixed/new': NewFixedCost,
      'plan/fixed/[id]': EditFixedCost,
    },
    { initialUrl },
  );

const press = (name: string | RegExp, role = 'button') =>
  fireEvent.press(screen.getByRole(role as 'button', { name }));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

/** Two taps that arrive before React can render anything in between. */
const doubleTap = (name: RegExp | string) => {
  const button = screen.getByRole('button', { name });
  return act(async () => {
    button.props.onClick({});
    button.props.onClick({});
  });
};

/** Presses a button of the last alert. */
async function answer(text: string) {
  const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)!.onPress!());
}

const seedSalary = (amountCents = 200000) =>
  recordMovement(mockDb, {
    kind: 'salary',
    amountCents,
    date: '2026-11-25',
    category: null,
    note: null,
  });

const seedFixedCost = (name: string, amountCents: number) =>
  addFixedCost(mockDb, {
    name,
    amountCents,
    frequency: 'monthly',
    nextDate: '2099-01-05',
    category: 'housing',
  });

/** The base example: salary 2,000 €, rent 700 €, phone 200 €. */
async function seedBase() {
  await seedSalary();
  await seedFixedCost('Rent', 70000);
  await seedFixedCost('Phone', 20000);
}

describe('fixed costs', () => {
  it('opens from the first screen and adds one', async () => {
    await seedSalary();
    await open('/');
    await screen.findByText('Add movement');
    await press('Plan');
    expect(await screen.findByText(/No fixed costs yet/)).toBeTruthy();
    expect(screen.getByText('You can save up to 100 %')).toBeTruthy();

    await press('Add fixed cost');
    await type('Name', 'Gym');
    await type('Amount', '700');
    await press('Every 4 weeks', 'radio');
    await press(/^Next payment, Choose a date/);
    // Unlike a movement, it can be in the future.
    expect(mockPicker!.maximumDate).toBeUndefined();
    await act(async () => mockPicker!.onValueChange({}, new Date(2099, 0, 5, 0, 10)));
    await press('Health', 'radio');
    await press('Save');

    expect(await screen.findByText('Gym')).toBeTruthy();
    expect(screen.getByText('Health · Every 4 weeks')).toBeTruthy();
    expect(screen.getByText('Next payment: 5 Jan 2099')).toBeTruthy();
    expect(screen.getByText('35 % of your salary')).toBeTruthy();
    expect(screen.getByText('You can save up to 65 %')).toBeTruthy();
  });

  it('R23: 900 € of 2,000 € → 45 % of the salary, up to 55 % of savings', async () => {
    await seedBase();
    await open();

    expect(await screen.findByText('900 €')).toBeTruthy();
    expect(screen.getByText('45 % of your salary')).toBeTruthy();
    expect(screen.getByText('You can save up to 55 %')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says what is missing, keeps what I typed and saves nothing', async () => {
    await open('/plan/fixed/new');
    await type('Amount', '1.234');
    await press('Save');

    expect(await screen.findByText('Enter a name.')).toBeTruthy();
    expect(screen.getByText(/Enter an amount above 0/)).toBeTruthy();
    expect(screen.getByText('Choose the date of the next payment.')).toBeTruthy();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByLabelText('Amount').props.value).toBe('1.234');
    expect(await listFixedExpenses(mockDb)).toEqual([]);
  });

  it('without a salary, says why there is no maximum and still saves the plan', async () => {
    await seedFixedCost('Rent', 70000);
    await open();
    expect(await screen.findByText(/Record a salary to see/)).toBeTruthy();
    expect(screen.queryByText(/of your salary$/)).toBeNull();

    await type('Savings %', '90');
    await press('Save savings %');

    expect(await screen.findByText('Saved.')).toBeTruthy();
  });

  it('R23: edits one, and warns that my savings no longer fit', async () => {
    await seedBase();
    await saveSavingsPercent(mockDb, 55);
    await open();
    await screen.findByText('Rent');
    await press(/^Rent/);
    expect((await screen.findByLabelText('Amount')).props.value).toBe('700');
    expect(screen.getByLabelText('Name').props.value).toBe('Rent');
    await type('Amount', '800');
    await press('Save');

    expect(
      await screen.findByText('Your savings of 55 % no longer fit. The new maximum is 50 %.'),
    ).toBeTruthy();
    expect(screen.getByText('1,000 €')).toBeTruthy();
  });

  it('R24: warns when the salary does not cover the fixed costs', async () => {
    await seedSalary(80000);
    await seedFixedCost('Rent', 90000);
    await open();

    expect(await screen.findByText(/Your salary does not cover your fixed costs/)).toBeTruthy();
  });

  it('cancels one only after confirming', async () => {
    await seedBase();
    await open();
    await screen.findByText('Phone');
    await press(/^Phone/);
    await screen.findByLabelText('Amount');
    await press('Cancel fixed cost');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await answer('Keep it');
    expect((await listFixedExpenses(mockDb)).every((f) => f.active)).toBe(true);

    await press('Cancel fixed cost');
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await answer('Cancel fixed cost');

    // The total, and the row of the rent.
    await waitFor(() => expect(screen.getAllByText('700 €')).toHaveLength(2));
    expect(screen.queryByText('Phone')).toBeNull();
  });

  it('a cancelled one cannot be opened', async () => {
    await seedFixedCost('Rent', 70000);
    const [rent] = await listFixedExpenses(mockDb);
    await cancelFixedCost(mockDb, rent.id);
    await open(`/plan/fixed/${rent.id}`);

    expect(await screen.findByText('This fixed cost no longer exists.')).toBeTruthy();
  });
});

describe('savings %', () => {
  it('R23: 60 % is not saved, with an explanation; 20 % is', async () => {
    await seedBase();
    await open();
    await screen.findByText('900 €');
    await type('Savings %', '60');
    await press('Save savings %');
    expect(await screen.findByText('With your fixed costs, the maximum is 55 %.')).toBeTruthy();
    expect(screen.getByLabelText('Savings %').props.value).toBe('60');
    expect(await listPlanVersions(mockDb)).toEqual([]);

    await type('Savings %', '20');
    await press('Save savings %');
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(screen.queryByText(/the maximum is/)).toBeNull();
    expect((await listPlanVersions(mockDb)).map((p) => p.savingsPercent)).toEqual([20]);
  });

  it('R19: says that this cycle keeps its goal, and it does', async () => {
    await saveSavingsPercent(mockDb, 20);
    await seedSalary();
    await open();
    expect(await screen.findByText(/This cycle keeps its goal of 400 €/)).toBeTruthy();
    expect(screen.getByLabelText('Savings %').props.value).toBe('20');

    await type('Savings %', '25');
    await press('Save savings %');

    await screen.findByText('Saved.');
    expect(screen.getByText(/This cycle keeps its goal of 400 €/)).toBeTruthy();
    expect((await listCycles(mockDb)).map((c) => c.goalCents)).toEqual([40000]);
  });

  it.each(['', '12.5', '101'])('rejects %j', async (text) => {
    await open();
    await screen.findByText(/No fixed costs yet/);
    await type('Savings %', text);
    await press('Save savings %');

    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeTruthy();
    expect(await listPlanVersions(mockDb)).toEqual([]);
  });

  it('clears the warning as soon as the new % fits', async () => {
    await seedBase();
    await saveSavingsPercent(mockDb, 55);
    await seedFixedCost('Gym', 10000);
    await open();
    await screen.findByText(/no longer fit/);
    await type('Savings %', '50');
    await press('Save savings %');

    await screen.findByText('Saved.');
    expect(screen.queryByText(/no longer fit/)).toBeNull();
  });

  it('forgets the old maximum when the fixed costs change', async () => {
    await seedBase();
    await open();
    await screen.findByText('900 €');
    await type('Savings %', '60');
    await press('Save savings %');
    await screen.findByText('With your fixed costs, the maximum is 55 %.');

    await press(/^Phone/);
    await screen.findByLabelText('Amount');
    await type('Amount', '100');
    await press('Save');

    expect(await screen.findByText('You can save up to 60 %')).toBeTruthy();
    expect(screen.queryByText(/the maximum is/)).toBeNull();
    expect(screen.getByLabelText('Savings %').props.value).toBe('60');
  });

  it('two fast taps save it once', async () => {
    await open();
    await screen.findByText(/No fixed costs yet/);
    await type('Savings %', '20');
    await doubleTap('Save savings %');

    await screen.findByText('Saved.');
    expect(await listPlanVersions(mockDb)).toHaveLength(1);
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('navigation', () => {
  it.each([
    ['a row', /^Rent/],
    ['"Add fixed cost"', 'Add fixed cost'],
  ])('a double tap on %s opens one form', async (_where, name) => {
    await seedBase();
    await open();
    await screen.findByText('Rent');
    await doubleTap(name);
    await screen.findByLabelText('Amount');

    await act(async () => router.back());

    expect(screen.queryByLabelText('Amount')).toBeNull();
    expect(screen.getByText('Rent')).toBeTruthy();
  });

  it('saving goes to the plan even when the form was the first screen', async () => {
    await seedFixedCost('Rent', 70000);
    const [rent] = await listFixedExpenses(mockDb);
    await open(`/plan/fixed/${rent.id}`);
    await screen.findByLabelText('Amount');
    await type('Amount', '750');
    await press('Save');

    await waitFor(() => expect(screen.getAllByText('750 €')).toHaveLength(2));
  });
});
