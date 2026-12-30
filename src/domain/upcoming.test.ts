/**
 * @jest-environment node
 */
import type { PocketSummary } from './savings';
import type { FixedExpense, FixedPayment } from './types';
import { dueStatus, upcomingPayments, type UpcomingInput, type UpcomingPayment } from './upcoming';

// Base example of docs/business-rules.md: rent 700 € on day 5 and phone 200 € on day 12.
const fixed = (
  id: number,
  name: string,
  amountCents: number,
  nextDate: string,
  extra: Partial<FixedExpense> = {},
): FixedExpense => ({
  id,
  name,
  amountCents,
  frequency: 'monthly',
  nextDate,
  paymentDay: Number(nextDate.slice(8)),
  category: 'other',
  active: true,
  ...extra,
});

const budget = (
  id: number,
  name: string,
  balanceCents: number,
  dueDate: string | null,
): PocketSummary => ({
  pocket: {
    id,
    name,
    type: 'budget',
    closedAt: null,
    dueDate,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  balanceCents,
});

/** A payment already recorded for that due date. */
const paid = (
  fixedExpenseId: number,
  dueDate: string,
  amountCents: number,
  extra: Partial<FixedPayment> = {},
): FixedPayment => ({
  id: 1,
  fixedExpenseId,
  dueDate,
  date: dueDate,
  plannedCents: amountCents,
  amountCents,
  category: 'other',
  note: null,
  ...extra,
});

const list = (input: Partial<UpcomingInput> & { today: string }) =>
  upcomingPayments({ fixedExpenses: [], fixedPayments: [], budgets: [], ...input });

/** One line per entry, to compare a whole list at once. */
const lines = (result: UpcomingPayment[]) =>
  result.map((p) => `${p.date} ${p.name} ${p.amountCents} ${p.status}`);

const rent = fixed(1, 'Rent', 70000, '2027-01-05', { category: 'housing' });
const phone = fixed(2, 'Phone', 20000, '2027-01-12', { category: 'subscriptions' });
const gift = budget(3, 'Birthday gift', 6000, '2027-01-03');

describe('upcomingPayments: the example of R29', () => {
  const plan = { fixedExpenses: [rent, phone], budgets: [gift] };

  it('R29: on 30 Dec: gift 3 Jan 60 €, rent 5 Jan 700 €, phone 12 Jan 200 €', () => {
    expect(list({ ...plan, today: '2026-12-30' })).toEqual([
      {
        source: 'budget',
        id: 3,
        name: 'Birthday gift',
        date: '2027-01-03',
        amountCents: 6000,
        status: 'upcoming',
      },
      {
        source: 'fixed',
        id: 1,
        name: 'Rent',
        date: '2027-01-05',
        amountCents: 70000,
        status: 'upcoming',
      },
      {
        source: 'fixed',
        id: 2,
        name: 'Phone',
        date: '2027-01-12',
        amountCents: 20000,
        status: 'upcoming',
      },
    ]);
  });

  it('R29: on 28 Dec the phone is not there yet: it is 15 days away', () => {
    expect(lines(list({ ...plan, today: '2026-12-28' }))).toEqual([
      '2027-01-03 Birthday gift 6000 upcoming',
      '2027-01-05 Rent 70000 upcoming',
    ]);
  });

  it('R29: on 29 Dec the phone is in the list: 14 days, the 14th included', () => {
    expect(lines(list({ ...plan, today: '2026-12-29' }))).toEqual([
      '2027-01-03 Birthday gift 6000 upcoming',
      '2027-01-05 Rent 70000 upcoming',
      '2027-01-12 Phone 20000 upcoming',
    ]);
  });

  it('R29: on 3 Jan the gift is for today', () => {
    expect(lines(list({ ...plan, today: '2027-01-03' }))).toEqual([
      '2027-01-03 Birthday gift 6000 today',
      '2027-01-05 Rent 70000 upcoming',
      '2027-01-12 Phone 20000 upcoming',
    ]);
  });

  it('R29: on 4 Jan, not paid, the gift is overdue and still first', () => {
    expect(lines(list({ ...plan, today: '2027-01-04' }))).toEqual([
      '2027-01-03 Birthday gift 6000 overdue',
      '2027-01-05 Rent 70000 upcoming',
      '2027-01-12 Phone 20000 upcoming',
    ]);
  });

  it('R29: on 5 Jan the rent is no longer in the list: it has been paid', () => {
    const result = list({
      fixedExpenses: [{ ...rent, nextDate: '2027-02-05' }, phone],
      fixedPayments: [paid(1, '2027-01-05', 70000)],
      budgets: [gift],
      today: '2027-01-05',
    });

    expect(lines(result)).toEqual([
      '2027-01-03 Birthday gift 6000 overdue',
      '2027-01-12 Phone 20000 upcoming',
    ]);
  });
});

describe('upcomingPayments: the window', () => {
  it('R29: an empty plan gives an empty list', () => {
    expect(list({ today: '2026-12-30' })).toEqual([]);
  });

  it('R29: fixed costs start tomorrow: one dated today is not listed', () => {
    const result = list({
      fixedExpenses: [
        fixed(1, 'Today', 1000, '2026-12-30'),
        fixed(2, 'Tomorrow', 2000, '2026-12-31'),
      ],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2026-12-31 Tomorrow 2000 upcoming']);
  });

  it('R29: the 14th day is included and the 15th is not, for both sources', () => {
    const result = list({
      fixedExpenses: [
        fixed(1, 'Fixed 14', 1000, '2027-01-13'),
        fixed(2, 'Fixed 15', 2000, '2027-01-14'),
      ],
      budgets: [
        budget(3, 'Budget 14', 3000, '2027-01-13'),
        budget(4, 'Budget 15', 4000, '2027-01-14'),
      ],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual([
      '2027-01-13 Fixed 14 1000 upcoming',
      '2027-01-13 Budget 14 3000 upcoming',
    ]);
  });

  it('R29: 14 calendar days across the March clock change', () => {
    const result = list({
      budgets: [budget(1, 'Day 14', 1000, '2027-04-03'), budget(2, 'Day 15', 2000, '2027-04-04')],
      today: '2027-03-20',
    });

    expect(lines(result)).toEqual(['2027-04-03 Day 14 1000 upcoming']);
  });

  it('R29: a cancelled fixed cost is not listed', () => {
    const result = list({
      fixedExpenses: [{ ...rent, active: false }, phone],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2027-01-12 Phone 20000 upcoming']);
  });
});

describe('upcomingPayments: budgets', () => {
  it('R16: a budget without a date is not listed', () => {
    expect(list({ budgets: [budget(1, 'No date', 6000, null)], today: '2026-12-30' })).toEqual([]);
  });

  it('R16: an open budget keeps its date however long ago it passed: overdue', () => {
    const result = list({
      budgets: [budget(1, 'Old', 6000, '2025-03-10')],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2025-03-10 Old 6000 overdue']);
  });

  it('R16: changing the date moves the budget; removing it takes it off the list', () => {
    const at = (dueDate: string | null) =>
      lines(list({ budgets: [budget(3, 'Gift', 6000, dueDate)], today: '2027-01-04' }));

    expect(at('2027-01-03')).toEqual(['2027-01-03 Gift 6000 overdue']);
    expect(at('2027-01-10')).toEqual(['2027-01-10 Gift 6000 upcoming']);
    expect(at(null)).toEqual([]);
  });

  it('R29: a budget is listed with what it holds (changed from 60 € to 80 €)', () => {
    const [entry] = list({
      budgets: [budget(3, 'Birthday gift', 8000, '2027-01-03')],
      today: '2026-12-30',
    });

    expect(entry.amountCents).toBe(8000);
  });

  // AMBIGUOUS: R29 says "the open budgets with a date, with what they hold". It does not exclude a
  // budget holding 0 or less (inconsistent data, D3), so both are listed with that amount.
  it('R29: an open budget holding 0 or a negative amount is still listed', () => {
    const result = list({
      budgets: [budget(1, 'Empty', 0, '2027-01-02'), budget(2, 'Short', -500, '2027-01-03')],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual([
      '2027-01-02 Empty 0 upcoming',
      '2027-01-03 Short -500 upcoming',
    ]);
  });

  // AMBIGUOUS: R29 says "a payment already recorded or deleted is not announced again", but by R16
  // deleting the payment of a budget opens it again. An open budget is listed like any other.
  it('R16: a budget open again after its payment was deleted is listed', () => {
    const result = list({
      budgets: [budget(3, 'Birthday gift', 6000, '2027-01-03')],
      today: '2027-01-04',
    });

    expect(lines(result)).toEqual(['2027-01-03 Birthday gift 6000 overdue']);
  });
});

describe('upcomingPayments: order', () => {
  it('R29: from the earliest to the latest, whatever the order of the input', () => {
    const result = list({
      fixedExpenses: [phone, rent],
      budgets: [
        budget(8, 'Later', 800, '2027-01-07'),
        budget(9, 'Old', 900, '2026-12-20'),
        budget(7, 'Older', 700, '2026-11-02'),
      ],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual([
      '2026-11-02 Older 700 overdue',
      '2026-12-20 Old 900 overdue',
      '2027-01-05 Rent 70000 upcoming',
      '2027-01-07 Later 800 upcoming',
      '2027-01-12 Phone 20000 upcoming',
    ]);
  });

  it('R29: on the same day, fixed costs first, then the order in which I created them', () => {
    const result = list({
      fixedExpenses: [
        fixed(12, 'Fixed second', 100, '2027-01-05'),
        fixed(11, 'Fixed first', 200, '2027-01-05'),
      ],
      budgets: [
        budget(4, 'Budget second', 300, '2027-01-05'),
        budget(2, 'Budget first', 400, '2027-01-05'),
      ],
      today: '2026-12-30',
    });

    expect(result.map((p) => `${p.source} ${p.id}`)).toEqual([
      'fixed 11',
      'fixed 12',
      'budget 2',
      'budget 4',
    ]);
  });
});

describe('upcomingPayments: recorded and deleted payments', () => {
  it('R29: a payment whose due date is already recorded is not announced again', () => {
    const result = list({
      fixedExpenses: [rent, phone],
      fixedPayments: [paid(1, '2027-01-05', 70000)],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2027-01-12 Phone 20000 upcoming']);
  });

  it('R17: a deleted payment (0 €) is not announced again', () => {
    const result = list({
      fixedExpenses: [rent],
      fixedPayments: [paid(1, '2027-01-05', 0, { plannedCents: 70000 })],
      today: '2026-12-30',
    });

    expect(result).toEqual([]);
  });

  it('R29: it is the due date that counts, not the edited real date', () => {
    const result = list({
      fixedExpenses: [rent],
      fixedPayments: [paid(1, '2026-12-05', 70000, { date: '2027-01-05' })],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2027-01-05 Rent 70000 upcoming']);
  });

  it('R29: a recorded payment of another fixed cost on the same date hides nothing', () => {
    const result = list({
      fixedExpenses: [rent],
      fixedPayments: [paid(2, '2027-01-05', 20000)],
      today: '2026-12-30',
    });

    expect(lines(result)).toEqual(['2027-01-05 Rent 70000 upcoming']);
  });

  it('R29: the amount is the one in the plan, not that of the last real bill', () => {
    const result = list({
      fixedExpenses: [fixed(5, 'Electricity', 6000, '2027-01-05')],
      fixedPayments: [paid(5, '2026-12-05', 7200, { plannedCents: 6000 })],
      today: '2026-12-30',
    });

    expect(result).toHaveLength(1);
    expect(result[0].amountCents).toBe(6000);
  });
});

describe('upcomingPayments: frequencies and payment day', () => {
  const lastDay = (nextDate: string) => fixed(1, 'Rent', 70000, nextDate, { paymentDay: 31 });

  it('R17: rent on the 31st: 31 Jan', () => {
    const result = list({ fixedExpenses: [lastDay('2027-01-31')], today: '2027-01-20' });

    expect(lines(result)).toEqual(['2027-01-31 Rent 70000 upcoming']);
  });

  it('R17: rent on the 31st: after 31 Jan comes 28 Feb', () => {
    const result = list({
      fixedExpenses: [lastDay('2027-01-31')],
      fixedPayments: [paid(1, '2027-01-31', 70000)],
      today: '2027-02-20',
    });

    expect(lines(result)).toEqual(['2027-02-28 Rent 70000 upcoming']);
  });

  it('R17: rent on the 31st: after 28 Feb it goes back to 31 Mar', () => {
    const result = list({
      fixedExpenses: [lastDay('2027-02-28')],
      fixedPayments: [paid(1, '2027-02-28', 70000)],
      today: '2027-03-20',
    });

    expect(lines(result)).toEqual(['2027-03-31 Rent 70000 upcoming']);
  });

  it('R17: a monthly cost on the 31st is paid on 29 Feb in a leap year', () => {
    const result = list({ fixedExpenses: [lastDay('2028-01-31')], today: '2028-02-20' });

    expect(lines(result)).toEqual(['2028-02-29 Rent 70000 upcoming']);
  });

  const gym = (nextDate: string) => fixed(4, 'Gym', 3000, nextDate, { frequency: 'every_4_weeks' });

  it('R17: gym 30 € every 4 weeks: the second payment is 28 days after the first', () => {
    const result = list({
      fixedExpenses: [gym('2027-01-01')],
      fixedPayments: [paid(4, '2027-01-01', 3000)],
      today: '2027-01-20',
    });

    expect(lines(result)).toEqual(['2027-01-29 Gym 3000 upcoming']);
  });

  it('R17: every 4 weeks does not keep the day of the month', () => {
    const result = list({
      fixedExpenses: [{ ...gym('2027-02-05'), paymentDay: 8 }],
      today: '2027-02-28',
    });

    expect(lines(result)).toEqual(['2027-03-05 Gym 3000 upcoming']);
  });

  it('R17: a next date several periods behind still gives the payment in the window', () => {
    const result = list({ fixedExpenses: [gym('2026-11-10')], today: '2026-12-30' });

    // 10 Nov, 8 Dec, 5 Jan.
    expect(lines(result)).toEqual(['2027-01-05 Gym 3000 upcoming']);
  });
});

// ---------------------------------------------------------------------------
// Property tests: random valid plans from a seeded generator.
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The day of the month of `date` set to `day`, or the last day of a shorter month. */
const onDay = (date: string, day: number) => {
  const [year, month] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${date.slice(0, 8)}${String(Math.min(day, last)).padStart(2, '0')}`;
};

function randomPlan(seed: number): UpcomingInput {
  const random = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const today = addDays('2026-01-01', int(0, 1100));

  const fixedExpenses: FixedExpense[] = [];
  const fixedPayments: FixedPayment[] = [];
  const fixedCount = int(0, 6);
  for (let i = 0; i < fixedCount; i++) {
    const id = fixedCount - i;
    const monthly = random() < 0.6;
    const around = addDays(today, int(-45, 30));
    const paymentDay = monthly ? int(1, 31) : Number(around.slice(8));
    const nextDate = monthly ? onDay(around, paymentDay) : around;
    fixedExpenses.push(
      fixed(id, `Fixed ${id}`, int(1, 100_000), nextDate, {
        frequency: monthly ? 'monthly' : 'every_4_weeks',
        paymentDay,
        active: random() < 0.8,
      }),
    );
    if (random() < 0.3) {
      const amount = random() < 0.5 ? 0 : int(1, 100_000);
      fixedPayments.push(paid(id, nextDate, amount, { id }));
    }
  }

  const budgets: PocketSummary[] = [];
  const budgetCount = int(0, 6);
  for (let i = 0; i < budgetCount; i++) {
    const id = 100 + budgetCount - i;
    const dueDate = random() < 0.25 ? null : addDays(today, int(-40, 30));
    budgets.push(budget(id, `Budget ${id}`, int(1, 100_000), dueDate));
  }

  return { fixedExpenses, fixedPayments, budgets, today };
}

function forRandomPlans(check: (input: UpcomingInput) => void) {
  for (let seed = 1; seed <= 500; seed++) {
    try {
      check(randomPlan(seed));
    } catch (error) {
      throw new Error(`Failed with seed ${seed}: ${(error as Error).message}`);
    }
  }
}

const keyOf = (p: UpcomingPayment) =>
  `${p.date} ${p.source === 'fixed' ? 0 : 1} ${String(p.id).padStart(6, '0')}`;

describe('upcomingPayments: properties over random plans', () => {
  it('R29: ordered by date, then fixed costs first, then id, with no repeated entry', () => {
    forRandomPlans((input) => {
      const result = upcomingPayments(input);
      const keys = result.map(keyOf);

      expect(keys).toEqual([...keys].sort());
      const entries = result.map((p) => `${p.source} ${p.id}`);
      expect(new Set(entries).size).toBe(entries.length);
    });
  });

  it('R29: inside the window, with the status that matches the date', () => {
    forRandomPlans((input) => {
      for (const p of upcomingPayments(input)) {
        expect(p.date <= addDays(input.today, 14)).toBe(true);
        if (p.source === 'fixed') expect(p.date > input.today).toBe(true);
        expect(p.status).toBe(
          p.date < input.today ? 'overdue' : p.date === input.today ? 'today' : 'upcoming',
        );
      }
    });
  });

  it('R29: only active fixed costs with the plan amount, and nothing already recorded', () => {
    forRandomPlans((input) => {
      for (const p of upcomingPayments(input).filter((entry) => entry.source === 'fixed')) {
        const cost = input.fixedExpenses.find((f) => f.id === p.id)!;

        expect(cost.active).toBe(true);
        expect(p.name).toBe(cost.name);
        expect(p.amountCents).toBe(cost.amountCents);
        expect(
          input.fixedPayments.some((f) => f.fixedExpenseId === p.id && f.dueDate === p.date),
        ).toBe(false);
      }
    });
  });

  it('R29: every payment of an active fixed cost that falls in the window is there', () => {
    forRandomPlans((input) => {
      const last = addDays(input.today, 14);
      const expected: string[] = [];
      for (const cost of input.fixedExpenses.filter((f) => f.active)) {
        let date = cost.nextDate;
        while (date <= last) {
          const recorded = input.fixedPayments.some(
            (f) => f.fixedExpenseId === cost.id && f.dueDate === date,
          );
          if (date > input.today && !recorded) expected.push(`${cost.id} ${date}`);
          date =
            cost.frequency === 'every_4_weeks'
              ? addDays(date, 28)
              : // The 1st of the next month, then the payment day.
                onDay(addDays(`${date.slice(0, 8)}28`, 7), cost.paymentDay);
        }
      }

      const found = upcomingPayments(input)
        .filter((p) => p.source === 'fixed')
        .map((p) => `${p.id} ${p.date}`);

      expect(found.sort()).toEqual(expected.sort());
    });
  });

  it('R29: exactly the budgets with a date up to the 14th day, with what they hold', () => {
    forRandomPlans((input) => {
      const last = addDays(input.today, 14);
      const expected = input.budgets
        .filter((b) => b.pocket.dueDate !== null && b.pocket.dueDate <= last)
        .map((b) => `${b.pocket.id} ${b.pocket.name} ${b.pocket.dueDate} ${b.balanceCents}`);

      const found = upcomingPayments(input)
        .filter((p) => p.source === 'budget')
        .map((p) => `${p.id} ${p.name} ${p.date} ${p.amountCents}`);

      expect(found.sort()).toEqual(expected.sort());
    });
  });

  it('R29: the list only informs: the inputs are not mutated', () => {
    forRandomPlans((input) => {
      const before = JSON.stringify(input);

      upcomingPayments(input);

      expect(JSON.stringify(input)).toBe(before);
    });
  });
});

describe('dueStatus (R29)', () => {
  it.each([
    ['2026-12-29', 'overdue', -1],
    ['2026-12-30', 'today', 0],
    ['2027-01-03', 'upcoming', 4],
  ])('on 30 Dec, %s is %s', (date, status, days) => {
    expect(dueStatus(date, '2026-12-30')).toEqual({ status, days });
  });
});
