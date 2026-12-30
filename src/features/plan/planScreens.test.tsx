/**
 * The plan screens end to end: the real routes and real SQLite. Only the native pieces are
 * replaced: the database connection and the date dialog.
 */
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listPlanVersions } from '@/data/planVersions';

import { answer, openApp, press, type } from '../shared/testApp';
import { recordMovement } from '../movements/movementUseCases';
import { addFixedCost, cancelFixedCost, saveSavingsPercent } from './planUseCases';
import { createStartedDb } from '../cycle/testing';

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

beforeEach(async () => {
  mockDb = await createStartedDb();
  mockPicker = null;
});

const open = (initialUrl = '/plan') => openApp(initialUrl);

/** A question or a notice, by its title. */
const dialog = async (title: string) => {
  const box = within(await screen.findByTestId('dialog'));
  expect(box.getByRole('header', { name: title })).toBeTruthy();
  return box;
};

/** Two taps that arrive before React can render anything in between. */
const doubleTap = (name: RegExp | string) => {
  const button = screen.getByRole('button', { name });
  return act(async () => {
    button.props.onClick({});
    button.props.onClick({});
  });
};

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
    await press('Plan', 'tab');
    expect(await screen.findByText(/No fixed costs yet/)).toBeTruthy();
    expect(screen.getByText(/you can save up to 100 %/)).toBeTruthy();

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

    expect(await screen.findByText('Gym added to your plan.')).toBeTruthy();
    expect(await screen.findByText('Gym')).toBeTruthy();
    expect(screen.getByText('Health · Every 4 weeks')).toBeTruthy();
    expect(screen.getByText('Next payment: 5 Jan 2099')).toBeTruthy();
    expect(screen.getByLabelText('Fixed costs, 35 %: 700 €')).toBeTruthy();
    expect(screen.getByText(/you can save up to 65 %/)).toBeTruthy();
  });

  it('R23: 900 € of 2,000 € → 45 % of the salary, up to 55 % of savings', async () => {
    await seedBase();
    await saveSavingsPercent(mockDb, 20);
    await open();

    expect(await screen.findByText('Your salary of 2,000 € goes to')).toBeTruthy();
    expect(screen.getByLabelText('Fixed costs, 45 %: 900 €')).toBeTruthy();
    expect(screen.getByLabelText('Savings, 20 %: 400 €')).toBeTruthy();
    expect(screen.getByLabelText('Free to spend: 700 €')).toBeTruthy();
    expect(screen.getByText(/you can save up to 55 %/)).toBeTruthy();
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
    expect(screen.getByLabelText('Fixed costs: 700 €')).toBeTruthy();
    expect(screen.queryByText(/^Your salary of/)).toBeNull();
    expect(screen.queryByText(/you can save up to/)).toBeNull();

    await type('Savings %', '90');
    await press('Save savings %');

    expect(await screen.findByText('Saved. Your goal is 90 % of your next salary.')).toBeTruthy();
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

    expect(await screen.findByText('Your savings of 55 % no longer fit')).toBeTruthy();
    expect(screen.getByText(/The new maximum is 50 %/)).toBeTruthy();
    expect(screen.getByLabelText('Fixed costs, 50 %: 1,000 €')).toBeTruthy();
    // R24: what fits, and not 55 % of the salary.
    expect(screen.getByLabelText('Savings, only what fits: 1,000 €')).toBeTruthy();

    // One tap writes the maximum; saving it is still mine to do.
    await press('Use 50 %');
    expect(screen.getByLabelText('Savings %').props.value).toBe('50');
    expect((await listPlanVersions(mockDb)).at(-1)!.savingsPercent).toBe(55);
  });

  it('R24: warns when the salary does not cover the fixed costs', async () => {
    await seedSalary(80000);
    await seedFixedCost('Rent', 90000);
    await open();

    expect(await screen.findByText(/Your salary does not cover your fixed costs/)).toBeTruthy();
    expect(screen.getByLabelText('Free to spend: −100 €')).toBeTruthy();
  });

  it('deletes one only after confirming', async () => {
    await seedBase();
    await open();
    await screen.findByText('Phone');
    await press(/^Phone/);
    await screen.findByLabelText('Amount');
    await press('Delete fixed cost');
    const question = await dialog('Delete Phone?');
    expect(question.getByText(/goes back to your free balance/)).toBeTruthy();
    await answer('Keep it');
    expect((await listFixedExpenses(mockDb)).every((f) => f.active)).toBe(true);

    await press('Delete fixed cost');
    await answer('Delete fixed cost');

    expect(await screen.findByText('Phone deleted from your plan.')).toBeTruthy();
    expect(await screen.findByLabelText('Fixed costs, 35 %: 700 €')).toBeTruthy();
    expect(screen.queryByText('Phone')).toBeNull();
  });

  it('a deleted one cannot be opened, and there is a way out', async () => {
    await seedFixedCost('Rent', 70000);
    const [rent] = await listFixedExpenses(mockDb);
    await cancelFixedCost(mockDb, rent.id);
    await open(`/plan/fixed/${rent.id}`);

    expect(await screen.findByText('This fixed cost no longer exists.')).toBeTruthy();
    await press('Go back');
    await waitFor(() => expect(screen.queryByText(/no longer exists/)).toBeNull());
    expect(screen.getByRole('tab', { name: 'Home' })).toBeTruthy();
  });
});

describe('savings %', () => {
  it('R23: 60 % is not saved, with an explanation; 20 % is', async () => {
    await seedBase();
    await open();
    await screen.findByLabelText('Fixed costs, 45 %: 900 €');
    await type('Savings %', '60');
    await press('Save savings %');
    expect(await screen.findByText('With your fixed costs, the maximum is 55 %.')).toBeTruthy();
    expect(screen.getByLabelText('Savings %').props.value).toBe('60');
    expect(await listPlanVersions(mockDb)).toEqual([]);

    await type('Savings %', '20');
    await press('Save savings %');
    expect(await screen.findByText('Saved. Your goal is 20 % of your next salary.')).toBeTruthy();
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

    await screen.findByText('Saved. Your goal is 25 % of your next salary.');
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

    await screen.findByText('Saved. Your goal is 50 % of your next salary.');
    expect(screen.queryByText(/no longer fit/)).toBeNull();
  });

  it('forgets the old maximum when the fixed costs change', async () => {
    await seedBase();
    await open();
    await screen.findByLabelText('Fixed costs, 45 %: 900 €');
    await type('Savings %', '60');
    await press('Save savings %');
    await screen.findByText('With your fixed costs, the maximum is 55 %.');

    await press(/^Phone/);
    await screen.findByLabelText('Amount');
    await type('Amount', '100');
    await press('Save');

    expect(await screen.findByText(/you can save up to 60 %/)).toBeTruthy();
    expect(screen.queryByText(/the maximum is/)).toBeNull();
    expect(screen.getByLabelText('Savings %').props.value).toBe('60');
  });

  it('two fast taps save it once', async () => {
    await open();
    await screen.findByText(/No fixed costs yet/);
    await type('Savings %', '20');
    await doubleTap('Save savings %');

    await screen.findByText('Saved. Your goal is 20 % of your next salary.');
    expect(await listPlanVersions(mockDb)).toHaveLength(1);
    expect(screen.queryByTestId('dialog')).toBeNull();
  });
});

describe('what I typed', () => {
  it('R23: "Use 55 %" writes the maximum, and then it can be saved', async () => {
    await seedBase();
    await open();
    await type('Savings %', '60');
    await press('Save savings %');
    await press('Use 55 %');
    expect(screen.queryByText(/the maximum is/)).toBeNull();
    expect(screen.getByLabelText('Savings %').props.value).toBe('55');
    await press('Save savings %');

    await screen.findByText('Saved. Your goal is 55 % of your next salary.');
    expect((await listPlanVersions(mockDb)).map((p) => p.savingsPercent)).toEqual([55]);
  });

  it('is kept when I go to another tab, and says that it is not saved', async () => {
    await saveSavingsPercent(mockDb, 20);
    await open();
    await type('Savings %', '30');
    await press('Home', 'tab');
    await press('Plan', 'tab');

    expect(await screen.findByText('Not saved yet. Your plan has 20 %.')).toBeTruthy();
    expect(screen.getByLabelText('Savings %').props.value).toBe('30');
    await press('Go back to 20 %');
    expect(screen.getByLabelText('Savings %').props.value).toBe('20');
    expect(screen.queryByText(/Not saved yet/)).toBeNull();
  });

  it('follows the plan when I have typed nothing', async () => {
    await saveSavingsPercent(mockDb, 20);
    await open();
    expect((await screen.findByLabelText('Savings %')).props.value).toBe('20');
    await press('Home', 'tab');
    await saveSavingsPercent(mockDb, 35);
    await press('Plan', 'tab');

    await waitFor(() => expect(screen.getByLabelText('Savings %').props.value).toBe('35'));
  });

  it('a fixed cost with changes asks before it closes', async () => {
    await seedFixedCost('Rent', 70000);
    await open();
    await press(/^Rent/);
    await press('Every 4 weeks', 'radio');
    await press('Close');
    await dialog('Leave without saving?');
    await answer('Keep editing');
    expect(screen.getByLabelText('Amount')).toBeTruthy();

    await press('Close');
    await answer('Leave');
    await waitFor(() => expect(screen.queryByLabelText('Amount')).toBeNull());
    expect((await listFixedExpenses(mockDb))[0].frequency).toBe('monthly');
  });
});

describe('setting up', () => {
  const atHome = () => screen.findByRole('tab', { name: 'Home', selected: true });

  it('"Continue" saves the % that I typed and shows the first screen', async () => {
    await open();
    await type('Savings %', '20');
    await press('Continue');

    expect(await atHome()).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Home' })).toBeTruthy();
    expect((await listPlanVersions(mockDb)).map((p) => p.savingsPercent)).toEqual([20]);
  });

  it('"Continue" without a % just goes on', async () => {
    await open('/');
    await press('Plan', 'tab');
    await press('Continue');

    expect(await atHome()).toBeTruthy();
    expect(await listPlanVersions(mockDb)).toEqual([]);
  });

  it('"Continue" with a wrong % says so and stays', async () => {
    await open();
    await type('Savings %', '120');
    await press('Continue');
    await dialog('Your savings % is not saved');
    await answer('OK');

    expect(screen.getByRole('tab', { name: 'Plan', selected: true })).toBeTruthy();
    expect(screen.getByLabelText('Savings %').props.value).toBe('120');
  });

  it('with a cycle there is nothing to continue', async () => {
    await seedSalary();
    await open();
    await screen.findByText(/No fixed costs yet/);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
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

  it('saving closes the form even when it was the first screen', async () => {
    await seedFixedCost('Rent', 70000);
    const [rent] = await listFixedExpenses(mockDb);
    await open(`/plan/fixed/${rent.id}`);
    await screen.findByLabelText('Amount');
    await type('Amount', '750');
    await press('Save');

    expect(await screen.findByText('Rent saved.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText('Amount')).toBeNull());
    await press('Plan', 'tab');
    expect(await screen.findByLabelText('Fixed costs: 750 €')).toBeTruthy();
  });
});
