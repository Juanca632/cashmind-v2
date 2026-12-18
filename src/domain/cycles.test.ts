/**
 * @jest-environment node
 */
import {
  checkPlan,
  cycleGoal,
  fixedCostPayment,
  fixedCostsReserve,
  openCycle,
  pendingSavings,
  recalculateGoal,
  salaryCoversFixedCosts,
  savedThisCycle,
} from './cycles';
import type {
  Category,
  Cycle,
  CycleRange,
  FixedExpense,
  Frequency,
  Movement,
  MovementDraft,
  MovementKind,
} from './types';

// Base example of docs/business-rules.md: salary 2,000 EUR, savings 20 %, fixed costs 900 EUR
// (rent 700 on day 5 + phone 200 on day 12). All amounts are integer cents.
const FIXED_POCKET = 1;
const LIVRET = 2;
const TRAVEL = 3;
const SAVINGS = new Set([LIVRET, TRAVEL]);
const RANGE: CycleRange = { start: '2026-11-25', nextStart: '2026-12-20' };

let nextId = 1;
function mv(
  kind: MovementKind,
  amountCents: number,
  fromPocketId: number | null,
  toPocketId: number | null,
  date: string,
  extra: Partial<Movement> = {},
): Movement {
  return {
    id: nextId++,
    date,
    kind,
    amountCents,
    fromPocketId,
    toPocketId,
    category: kind === 'expense' || kind === 'refund' ? 'other' : null,
    note: null,
    fixedExpenseId: null,
    cycleId: null,
    ...extra,
  };
}

const salaryMv = (cents: number, date = '2026-11-25') => mv('salary', cents, null, null, date);
const save = (cents: number, date = '2026-11-26', pocket = LIVRET) =>
  mv('transfer', cents, null, pocket, date);
const withdraw = (cents: number, date = '2026-11-27', pocket = LIVRET) =>
  mv('transfer', cents, pocket, null, date);

function fixed(id: number, amountCents: number, extra: Partial<FixedExpense> = {}): FixedExpense {
  return {
    id,
    name: `fixed ${id}`,
    amountCents,
    frequency: 'monthly' as Frequency,
    nextDate: '2026-12-05',
    category: 'housing' as Category,
    active: true,
    ...extra,
  };
}

const RENT = fixed(10, 70000, { name: 'rent' });
const PHONE = fixed(11, 20000, { name: 'phone', nextDate: '2026-12-12', category: 'other' });

function cycleOf(extra: Partial<Cycle> = {}): Cycle {
  return {
    id: 1,
    salaryMovementId: 1,
    startDate: '2026-11-25',
    savingsPercent: 20,
    goalCents: 40000,
    fixedReservedCents: 90000,
    savingsDone: false,
    ...extra,
  };
}

function draftToMovement(d: MovementDraft): Movement {
  return { ...d, id: nextId++, cycleId: null };
}

/** D3 by hand: money in the free balance (`null` place). */
function freeBalance(movements: readonly Movement[]): number {
  let total = 0;
  for (const m of movements) {
    if (m.toPocketId === null && m.kind !== 'expense') total += m.amountCents;
    if (m.fromPocketId === null && (m.kind === 'expense' || m.kind === 'transfer')) {
      total -= m.amountCents;
    }
  }
  return total;
}

/** D3 by hand: money in one pocket. */
function pocketBalance(movements: readonly Movement[], pocketId: number): number {
  let total = 0;
  for (const m of movements) {
    if (m.toPocketId === pocketId) total += m.amountCents;
    if (m.fromPocketId === pocketId) total -= m.amountCents;
  }
  return total;
}

/** R6 by hand: can spend = free balance - pending savings. */
const canSpendOf = (free: number, pending: number) => free - pending;

// Small seeded generator (mulberry32) so a failure can be reproduced from its seed.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rnd: () => number, min: number, max: number) =>
  min + Math.floor(rnd() * (max - min + 1));

/** Runs `body` for 250 seeds; a failure message always carries the seed. */
function forSeeds(baseSeed: number, body: (rnd: () => number, seed: number) => void): void {
  for (let i = 0; i < 250; i++) {
    const seed = baseSeed + i;
    try {
      body(mulberry32(seed), seed);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      throw new Error(`seed ${seed}: ${message}`);
    }
  }
}

function expectEq(actual: unknown, expected: unknown, what: string): void {
  if (actual !== expected)
    throw new Error(`${what}: expected ${String(expected)}, got ${String(actual)}`);
}

function dayOffset(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const inRange = (date: string) => date >= RANGE.start && date < (RANGE.nextStart as string);

describe('fixedCostsReserve (R4, R17)', () => {
  it('R4: salary arrives -> 900 EUR set aside (rent 700 + phone 200)', () => {
    expect(fixedCostsReserve([RENT, PHONE])).toBe(90000);
  });

  it('R17: one payment of each fixed cost, whatever the frequency (gym 30 EUR every 4 weeks)', () => {
    const gym = fixed(12, 3000, { frequency: 'every_4_weeks', name: 'gym' });
    expect(fixedCostsReserve([RENT, PHONE, gym])).toBe(93000);
  });

  it('R17: cancelled fixed costs do not count', () => {
    const cancelled = fixed(13, 5000, { active: false });
    expect(fixedCostsReserve([RENT, PHONE, cancelled])).toBe(90000);
  });

  it('R4: no fixed costs -> nothing set aside', () => {
    expect(fixedCostsReserve([])).toBe(0);
  });

  it('R4: property - reserve = sum of the active amounts, once each (250 random lists)', () => {
    forSeeds(4000, (rnd) => {
      const list: FixedExpense[] = [];
      let expected = 0;
      const n = int(rnd, 0, 8);
      for (let i = 0; i < n; i++) {
        const active = rnd() < 0.8;
        const amount = int(rnd, 1, 200000);
        list.push(
          fixed(i + 1, amount, {
            active,
            frequency: rnd() < 0.5 ? 'monthly' : 'every_4_weeks',
          }),
        );
        if (active) expected += amount;
      }
      expectEq(fixedCostsReserve(list), expected, 'reserve');
    });
  });
});

describe('cycleGoal (R3, R13, R24)', () => {
  it('R3: 20 % x 2,000 EUR = 400 EUR', () => {
    expect(cycleGoal(200000, 20, 90000)).toBe(40000);
  });

  it('R3: if I earn 2,500 EUR the goal is 500 EUR', () => {
    expect(cycleGoal(250000, 20, 90000)).toBe(50000);
  });

  it('R24: salary 1,100 EUR, fixed 900 EUR, 20 % = 220 EUR -> goal capped at 200 EUR', () => {
    expect(cycleGoal(110000, 20, 90000)).toBe(20000);
  });

  it('R24: salary 800 EUR -> goal 0 EUR (never negative)', () => {
    expect(cycleGoal(80000, 20, 90000)).toBe(0);
  });

  it('R24: salary equal to the fixed costs -> goal 0 EUR', () => {
    expect(cycleGoal(90000, 20, 90000)).toBe(0);
  });

  it('R3: 0 % -> goal 0', () => {
    expect(cycleGoal(200000, 0, 90000)).toBe(0);
  });

  it('R24: a goal exactly equal to what is left after fixed costs is not cut', () => {
    // 55 % of 2,000 = 1,100 = 2,000 - 900
    expect(cycleGoal(200000, 55, 90000)).toBe(110000);
  });

  it('R13: other income during the cycle does not change the goal (400 EUR stays 400 EUR)', () => {
    const goal = cycleGoal(200000, 20, 90000);
    const sale = mv('other_income', 5000, null, null, '2026-12-03');
    const refund = mv('refund', 3000, null, null, '2026-12-04');
    const saved = savedThisCycle([salaryMv(200000), sale, refund], RANGE, SAVINGS);
    expect(saved).toBe(0);
    expect(pendingSavings(goal, saved, false)).toBe(40000);
    expect(goal).toBe(40000);
  });

  it('R3/R24: property - goal = min(% x salary, max(0, salary - fixed)), never negative (250 cases)', () => {
    forSeeds(1000, (rnd) => {
      const salary = int(rnd, 0, 600000) * 100; // whole euros so that % x salary is exact
      const percent = int(rnd, 0, 100);
      const fixedCents = int(rnd, 0, 700000);
      const expected = Math.min((percent * salary) / 100, Math.max(0, salary - fixedCents));
      const goal = cycleGoal(salary, percent, fixedCents);
      expectEq(goal, expected, 'goal');
      if (goal < 0) throw new Error('goal below 0');
    });
  });
});

describe('salaryCoversFixedCosts (R24)', () => {
  it('R24: salary 2,000 EUR covers 900 EUR of fixed costs', () => {
    expect(salaryCoversFixedCosts(200000, 90000)).toBe(true);
  });

  it('R24: salary 800 EUR does not cover 900 EUR -> warning', () => {
    expect(salaryCoversFixedCosts(80000, 90000)).toBe(false);
  });

  it('R24: salary 1,100 EUR covers 900 EUR', () => {
    expect(salaryCoversFixedCosts(110000, 90000)).toBe(true);
  });

  it('R24: salary exactly equal to the fixed costs covers them', () => {
    expect(salaryCoversFixedCosts(90000, 90000)).toBe(true);
  });

  it('R24: no fixed costs -> always covered', () => {
    expect(salaryCoversFixedCosts(0, 0)).toBe(true);
  });
});

describe('openCycle (R2, R3, R4, R12, R19, R24)', () => {
  const base = (salary: Movement, percent = 20, fixedExpenses = [RENT, PHONE]) =>
    openCycle({ salary, savingsPercent: percent, fixedExpenses, fixedPocketId: FIXED_POCKET });

  it('R2: the cycle starts on the day the salary arrives (25 Nov), not on the 1st', () => {
    const salary = salaryMv(200000, '2026-11-25');
    const { cycle } = base(salary);
    expect(cycle.startDate).toBe('2026-11-25');
    expect(cycle.salaryMovementId).toBe(salary.id);
  });

  it('R3, R4, R19: base example snapshot - goal 400 EUR, reserved 900 EUR, 20 %, not done', () => {
    const { cycle, salaryCoversFixedCosts: covers } = base(salaryMv(200000));
    expect(cycle.goalCents).toBe(40000);
    expect(cycle.fixedReservedCents).toBe(90000);
    expect(cycle.savingsPercent).toBe(20);
    expect(cycle.savingsDone).toBe(false);
    expect(covers).toBe(true);
  });

  it('R4: the reserve is a transfer of 900 EUR from the free balance to the fixed pocket, dated on the salary day', () => {
    const { reserve } = base(salaryMv(200000, '2026-11-25'));
    expect(reserve).not.toBeNull();
    expect(reserve).toMatchObject({
      kind: 'transfer',
      amountCents: 90000,
      fromPocketId: null,
      toPocketId: FIXED_POCKET,
      date: '2026-11-25',
    });
  });

  it('R4: no fixed costs -> no reserve movement', () => {
    const { reserve, cycle } = base(salaryMv(200000), 20, []);
    expect(reserve).toBeNull();
    expect(cycle.fixedReservedCents).toBe(0);
    expect(cycle.goalCents).toBe(40000);
  });

  it('R6: salary arrives -> free 2,000 - 900 = 1,100 EUR, pending 400 EUR -> can spend 700 EUR', () => {
    const salary = salaryMv(200000);
    const { cycle, reserve } = base(salary);
    const movements = [salary, draftToMovement(reserve as MovementDraft)];
    const free = freeBalance(movements);
    expect(free).toBe(110000);
    expect(canSpendOf(free, pendingSavings(cycle.goalCents, 0, false))).toBe(70000);
  });

  it('R9: salary arrives -> 2,000 = 1,100 (free) + 900 (fixed pocket)', () => {
    const salary = salaryMv(200000);
    const { reserve } = base(salary);
    const movements = [salary, draftToMovement(reserve as MovementDraft)];
    expect(freeBalance(movements) + pocketBalance(movements, FIXED_POCKET)).toBe(200000);
  });

  it('R19: a plan change applies from the next cycle - 25 % on a 2,000 EUR salary -> 500 EUR', () => {
    const current = base(salaryMv(200000, '2026-11-25'), 20);
    const next = base(salaryMv(200000, '2026-12-20'), 25);
    expect(current.cycle.goalCents).toBe(40000);
    expect(next.cycle.goalCents).toBe(50000);
    expect(next.cycle.savingsPercent).toBe(25);
  });

  it('R24: salary 1,100 EUR, fixed 900 EUR, 20 % -> goal 200 EUR, can spend 0 EUR', () => {
    const salary = salaryMv(110000);
    const { cycle, reserve, salaryCoversFixedCosts: covers } = base(salary);
    const movements = [salary, draftToMovement(reserve as MovementDraft)];
    expect(cycle.goalCents).toBe(20000);
    expect(covers).toBe(true);
    expect(canSpendOf(freeBalance(movements), pendingSavings(cycle.goalCents, 0, false))).toBe(0);
  });

  it('R24: salary 800 EUR -> goal 0, can spend -100 EUR, warning flag false', () => {
    const salary = salaryMv(80000);
    const { cycle, reserve, salaryCoversFixedCosts: covers } = base(salary);
    const movements = [salary, draftToMovement(reserve as MovementDraft)];
    expect(cycle.goalCents).toBe(0);
    expect(cycle.fixedReservedCents).toBe(90000);
    expect(covers).toBe(false);
    expect(canSpendOf(freeBalance(movements), pendingSavings(cycle.goalCents, 0, false))).toBe(
      -10000,
    );
  });

  it('R4/R9: property - free + fixed pocket = salary, reserve = active fixed costs (250 cases)', () => {
    forSeeds(2000, (rnd) => {
      const salaryCents = int(rnd, 1, 800000);
      const list: FixedExpense[] = [];
      const n = int(rnd, 0, 6);
      for (let i = 0; i < n; i++) {
        list.push(fixed(i + 1, int(rnd, 1, 150000), { active: rnd() < 0.8 }));
      }
      const salary = salaryMv(salaryCents);
      const percent = int(rnd, 0, 100);
      const {
        cycle,
        reserve,
        salaryCoversFixedCosts: covers,
      } = openCycle({
        salary,
        savingsPercent: percent,
        fixedExpenses: list,
        fixedPocketId: FIXED_POCKET,
      });
      const expectedReserve = list.reduce((s, f) => s + (f.active ? f.amountCents : 0), 0);
      expectEq(cycle.fixedReservedCents, expectedReserve, 'fixedReservedCents');
      expectEq(reserve === null ? 0 : reserve.amountCents, expectedReserve, 'reserve amount');
      expectEq(covers, salaryCents >= expectedReserve, 'covers');
      const movements = [salary, ...(reserve ? [draftToMovement(reserve)] : [])];
      expectEq(
        freeBalance(movements) + pocketBalance(movements, FIXED_POCKET),
        salaryCents,
        'free + fixed pocket',
      );
      if (cycle.goalCents < 0) throw new Error('goal below 0');
      if (cycle.goalCents > Math.max(0, salaryCents - expectedReserve)) {
        throw new Error('goal above what is left after fixed costs');
      }
    });
  });
});

describe('recalculateGoal (D2)', () => {
  it('D2: salary edited 2,000 -> 2,500 EUR, same stored 20 % -> goal 500 EUR', () => {
    expect(recalculateGoal(cycleOf(), 250000)).toBe(50000);
  });

  it('D2/R24: salary edited down to 1,000 EUR -> 20 % = 200 EUR, capped at 100 EUR', () => {
    // 20 % x 1,000 = 200 EUR but only 100 EUR is left after the stored 900 EUR reserve.
    expect(recalculateGoal(cycleOf(), 100000)).toBe(10000);
  });

  it('D2/R24: edited salary below the stored reserve -> goal 0', () => {
    expect(recalculateGoal(cycleOf(), 80000)).toBe(0);
  });

  it('D2/R19: uses the cycle stored % (25 %), not any current plan', () => {
    const c = cycleOf({ savingsPercent: 25, goalCents: 50000 });
    expect(recalculateGoal(c, 200000)).toBe(50000);
  });

  it('D2: the same salary gives back the stored goal', () => {
    expect(recalculateGoal(cycleOf(), 200000)).toBe(40000);
  });

  it('D2: does not modify the cycle it receives', () => {
    const c = cycleOf();
    recalculateGoal(c, 250000);
    expect(c).toEqual(cycleOf());
  });

  it('D2: property - equals cycleGoal(newSalary, stored %, stored reserve) (250 cases)', () => {
    forSeeds(3000, (rnd) => {
      const c = cycleOf({
        savingsPercent: int(rnd, 0, 100),
        fixedReservedCents: int(rnd, 0, 500000),
      });
      const salary = int(rnd, 0, 600000) * 100;
      const expected = Math.min(
        (c.savingsPercent * salary) / 100,
        Math.max(0, salary - c.fixedReservedCents),
      );
      expectEq(recalculateGoal(c, salary), expected, 'recalculated goal');
    });
  });
});

describe('savedThisCycle (R11, R13, R26)', () => {
  it('R11: I move 250 EUR to Livret A -> saved 250 EUR', () => {
    expect(savedThisCycle([save(25000)], RANGE, SAVINGS)).toBe(25000);
  });

  it('R11: I save 400 EUR and take out 300 EUR -> saved 100 EUR', () => {
    expect(savedThisCycle([save(40000), withdraw(30000)], RANGE, SAVINGS)).toBe(10000);
  });

  it('R11: empty list -> 0', () => {
    expect(savedThisCycle([], RANGE, SAVINGS)).toBe(0);
  });

  it('R11: taking out savings from previous cycles does not create pending savings (never below 0)', () => {
    expect(savedThisCycle([withdraw(30000)], RANGE, SAVINGS)).toBe(0);
  });

  it('R11: saved this cycle is never below 0 even when withdrawals exceed savings', () => {
    expect(savedThisCycle([save(10000), withdraw(30000)], RANGE, SAVINGS)).toBe(0);
  });

  it('R11: I can save more than the goal (500 EUR) -> saved 500 EUR', () => {
    expect(savedThisCycle([save(50000)], RANGE, SAVINGS)).toBe(50000);
  });

  it('R11: sums several savings pockets', () => {
    expect(
      savedThisCycle(
        [save(10000, '2026-11-26', LIVRET), save(5000, '2026-11-27', TRAVEL)],
        RANGE,
        SAVINGS,
      ),
    ).toBe(15000);
  });

  it('R2: a transfer on the start date itself counts', () => {
    expect(savedThisCycle([save(10000, '2026-11-25')], RANGE, SAVINGS)).toBe(10000);
  });

  it('R2: a transfer on the day before the next salary (19 Dec) counts', () => {
    expect(savedThisCycle([save(10000, '2026-12-19')], RANGE, SAVINGS)).toBe(10000);
  });

  it('R2: a transfer on the next salary day (20 Dec) belongs to the next cycle', () => {
    expect(savedThisCycle([save(10000, '2026-12-20')], RANGE, SAVINGS)).toBe(0);
  });

  it('R2: a transfer before the cycle start (24 Nov) does not count', () => {
    expect(savedThisCycle([save(10000, '2026-11-24')], RANGE, SAVINGS)).toBe(0);
  });

  it('R2: an open cycle (nextStart null) counts everything from the start on', () => {
    const open: CycleRange = { start: '2026-11-25', nextStart: null };
    expect(
      savedThisCycle([save(10000, '2026-11-24'), save(7000, '2027-03-01')], open, SAVINGS),
    ).toBe(7000);
  });

  it('R26: flight 450 EUR paid from Travel is not taking out savings -> saved unchanged', () => {
    const topUp = save(60000, '2026-11-26', TRAVEL);
    const flight = mv('expense', 45000, TRAVEL, null, '2026-12-02', { category: 'transport' });
    expect(savedThisCycle([topUp], RANGE, SAVINGS)).toBe(60000);
    expect(savedThisCycle([topUp, flight], RANGE, SAVINGS)).toBe(60000);
  });

  it('R26: travel 600 EUR, flight 450 EUR from Travel -> Travel 150 EUR; can spend stays 700 EUR; pending unchanged', () => {
    const salary = salaryMv(200000);
    const { cycle, reserve } = openCycle({
      salary,
      savingsPercent: 20,
      fixedExpenses: [RENT, PHONE],
      fixedPocketId: FIXED_POCKET,
    });
    const reserveMv = draftToMovement(reserve as MovementDraft);
    // Travel pocket already holds 600 EUR from before this cycle (opening balance).
    const opening = mv('opening', 60000, null, TRAVEL, '2026-11-01');
    const before = [salary, reserveMv, opening];
    const flight = mv('expense', 45000, TRAVEL, null, '2026-12-02', { category: 'transport' });
    const after = [...before, flight];
    const pendingBefore = pendingSavings(
      cycle.goalCents,
      savedThisCycle(before, RANGE, SAVINGS),
      false,
    );
    const pendingAfter = pendingSavings(
      cycle.goalCents,
      savedThisCycle(after, RANGE, SAVINGS),
      false,
    );
    expect(pocketBalance(after, TRAVEL)).toBe(15000);
    expect(pendingAfter).toBe(pendingBefore);
    expect(canSpendOf(freeBalance(after), pendingAfter)).toBe(
      canSpendOf(freeBalance(before), pendingBefore),
    );
  });

  it('R11: moves between two savings pockets are not saving nor taking out', () => {
    const t = mv('transfer', 20000, LIVRET, TRAVEL, '2026-12-01');
    expect(savedThisCycle([save(10000), t], RANGE, SAVINGS)).toBe(10000);
  });

  it('R11: a transfer from the free balance to a non-savings pocket (fixed) is not saving', () => {
    const toFixed = mv('transfer', 90000, null, FIXED_POCKET, '2026-11-25');
    expect(savedThisCycle([toFixed], RANGE, SAVINGS)).toBe(0);
  });

  it('R13: other income and refunds into the free balance are not saving', () => {
    const sale = mv('other_income', 5000, null, null, '2026-12-03');
    const refund = mv('refund', 3000, null, null, '2026-12-04');
    expect(savedThisCycle([sale, refund], RANGE, SAVINGS)).toBe(0);
  });

  it('R18: AMBIGUOUS - an opening balance into a savings pocket is not saving', () => {
    // AMBIGUOUS: R11 defines saving as "me moving money from the free balance to a savings pocket"
    // and R18 says opening balances are not income; I read that an opening movement is never
    // saving, even when it is dated inside the cycle (the start date can be the cycle's start).
    const opening = mv('opening', 60000, null, LIVRET, '2026-11-25');
    expect(savedThisCycle([opening], RANGE, SAVINGS)).toBe(0);
  });

  it('R11: property - saved = max(0, in - out) over transfers inside the cycle only (250 lists)', () => {
    forSeeds(5000, (rnd) => {
      const list: Movement[] = [];
      let net = 0;
      const n = int(rnd, 0, 14);
      for (let i = 0; i < n; i++) {
        const date = dayOffset('2026-11-20', int(rnd, 0, 35));
        const pocket = rnd() < 0.5 ? LIVRET : TRAVEL;
        const amount = int(rnd, 1, 80000);
        const r = rnd();
        if (r < 0.4) {
          list.push(save(amount, date, pocket));
          if (inRange(date)) net += amount;
        } else if (r < 0.7) {
          list.push(withdraw(amount, date, pocket));
          if (inRange(date)) net -= amount;
        } else if (r < 0.85) {
          list.push(mv('expense', amount, pocket, null, date, { category: 'leisure' }));
        } else {
          list.push(mv('other_income', amount, null, null, date));
        }
      }
      expectEq(savedThisCycle(list, RANGE, SAVINGS), Math.max(0, net), 'saved');
    });
  });
});

describe('pendingSavings (R11)', () => {
  it('R11: goal 400 EUR, nothing saved -> pending 400 EUR', () => {
    expect(pendingSavings(40000, 0, false)).toBe(40000);
  });

  it('R11: goal 400 EUR, 250 EUR moved to Livret A -> pending 150 EUR', () => {
    expect(pendingSavings(40000, 25000, false)).toBe(15000);
  });

  it('R11: saved 500 EUR on a 400 EUR goal -> pending 0 (never below 0)', () => {
    expect(pendingSavings(40000, 50000, false)).toBe(0);
  });

  it('R11: saved exactly the goal -> pending 0', () => {
    expect(pendingSavings(40000, 40000, false)).toBe(0);
  });

  it('R11: I save 400 EUR and take out 300 EUR -> I am missing 300 EUR again', () => {
    const saved = savedThisCycle([save(40000), withdraw(30000)], RANGE, SAVINGS);
    expect(pendingSavings(40000, saved, false)).toBe(30000);
  });

  it('R11: "Done for this cycle" sets pending to 0 without changing anything else', () => {
    expect(pendingSavings(40000, 25000, true)).toBe(0);
    expect(pendingSavings(40000, 0, true)).toBe(0);
  });

  it('R24: goal 0 -> pending 0', () => {
    expect(pendingSavings(0, 0, false)).toBe(0);
  });

  it('R11: property - pending = max(0, goal - saved), 0 when done (250 cases)', () => {
    forSeeds(6000, (rnd) => {
      const goal = int(rnd, 0, 300000);
      const saved = int(rnd, 0, 400000);
      const done = rnd() < 0.3;
      expectEq(pendingSavings(goal, saved, done), done ? 0 : Math.max(0, goal - saved), 'pending');
    });
  });
});

describe('can spend with savings (R6, R11 - acceptance criteria)', () => {
  // Salary 2,000, fixed 900 set aside: free 1,100, goal 400.
  let start: Movement[] = [];
  let goal = 0;
  beforeEach(() => {
    const salary = salaryMv(200000);
    const opened = openCycle({
      salary,
      savingsPercent: 20,
      fixedExpenses: [RENT, PHONE],
      fixedPocketId: FIXED_POCKET,
    });
    start = [salary, draftToMovement(opened.reserve as MovementDraft)];
    goal = opened.cycle.goalCents;
  });
  const spendable = (movements: Movement[], done = false) =>
    canSpendOf(
      freeBalance(movements),
      pendingSavings(goal, savedThisCycle(movements, RANGE, SAVINGS), done),
    );

  it('R11: I move 250 EUR to Livret A -> free 850, pending 150, can spend stays 700 EUR', () => {
    const movements = [...start, save(25000)];
    expect(freeBalance(movements)).toBe(85000);
    expect(pendingSavings(goal, savedThisCycle(movements, RANGE, SAVINGS), false)).toBe(15000);
    expect(spendable(movements)).toBe(70000);
  });

  it('R11: I tap "Done" -> pending 0 -> can spend 850 EUR', () => {
    const movements = [...start, save(25000)];
    expect(spendable(movements, true)).toBe(85000);
  });

  it('R11: I save 500 EUR -> free 600, pending 0 -> can spend 600 EUR', () => {
    const movements = [...start, save(50000)];
    expect(freeBalance(movements)).toBe(60000);
    expect(spendable(movements)).toBe(60000);
  });

  it('R11: saving up to the goal does not change can spend (700 EUR before and after 400 EUR)', () => {
    expect(spendable(start)).toBe(70000);
    expect(spendable([...start, save(40000)])).toBe(70000);
  });

  it('R11: withdrawing this cycle savings re-creates pending savings (save 400, take out 300 -> missing 300)', () => {
    const movements = [...start, save(40000), withdraw(30000)];
    // free: 1,100 − 400 saved + 300 taken out = 1,000 €; can spend = 1,000 − 300 pending = 700 €
    expect(freeBalance(movements)).toBe(100000);
    expect(pendingSavings(goal, savedThisCycle(movements, RANGE, SAVINGS), false)).toBe(30000);
    expect(spendable(movements)).toBe(70000);
  });

  it('R11: withdrawing savings from a previous cycle does not create pending savings', () => {
    const old = mv('opening', 100000, null, LIVRET, '2026-11-01');
    const movements = [...start, old, withdraw(30000)];
    expect(pendingSavings(goal, savedThisCycle(movements, RANGE, SAVINGS), false)).toBe(40000);
    // the 300 EUR taken out is free money: can spend rises by 300 EUR
    expect(spendable(movements)).toBe(70000 + 30000);
  });

  it('R7: a normal expense of 30 EUR lowers can spend 700 -> 670 EUR (pending untouched)', () => {
    const food = mv('expense', 3000, null, null, '2026-12-02', { category: 'eating_out' });
    expect(spendable([...start, food])).toBe(67000);
  });

  it('R11: property - saving x changes can spend only by what exceeds the pending (250 cases)', () => {
    forSeeds(7000, (rnd) => {
      const movements: Movement[] = [...start];
      const steps = int(rnd, 0, 6);
      for (let i = 0; i < steps; i++) {
        const before = spendable(movements);
        const saved = savedThisCycle(movements, RANGE, SAVINGS);
        const pending = pendingSavings(goal, saved, false);
        const amount = int(rnd, 1, 60000);
        const date = dayOffset('2026-11-25', int(rnd, 0, 20));
        movements.push(save(amount, date));
        const after = spendable(movements);
        expectEq(after, before - Math.max(0, amount - pending), 'can spend after saving');
      }
    });
  });
});

describe('fixedCostPayment (R5, R17, D3)', () => {
  it('R5: rent 700 EUR paid on day 5 from a pocket holding 900 EUR -> one expense from the pocket', () => {
    const drafts = fixedCostPayment(RENT, FIXED_POCKET, 90000, '2026-12-05');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      kind: 'expense',
      amountCents: 70000,
      fromPocketId: FIXED_POCKET,
      toPocketId: null,
      date: '2026-12-05',
      category: 'housing',
      fixedExpenseId: RENT.id,
    });
  });

  it('R5: the pocket goes 900 -> 200 EUR and can spend does not change', () => {
    const salary = salaryMv(200000);
    const { cycle, reserve } = openCycle({
      salary,
      savingsPercent: 20,
      fixedExpenses: [RENT, PHONE],
      fixedPocketId: FIXED_POCKET,
    });
    const before = [salary, draftToMovement(reserve as MovementDraft)];
    const paid = fixedCostPayment(
      RENT,
      FIXED_POCKET,
      pocketBalance(before, FIXED_POCKET),
      '2026-12-05',
    );
    const after = [...before, ...paid.map(draftToMovement)];
    const pending = pendingSavings(cycle.goalCents, 0, false);
    expect(pocketBalance(before, FIXED_POCKET)).toBe(90000);
    expect(pocketBalance(after, FIXED_POCKET)).toBe(20000);
    expect(canSpendOf(freeBalance(after), pending)).toBe(canSpendOf(freeBalance(before), pending));
    expect(canSpendOf(freeBalance(after), pending)).toBe(70000);
  });

  it('R17: gym 30 EUR every 4 weeks, second payment with an empty pocket -> 30 EUR from the free balance (can spend -30 EUR)', () => {
    const gym = fixed(12, 3000, { frequency: 'every_4_weeks', category: 'health' });
    const drafts = fixedCostPayment(gym, FIXED_POCKET, 0, '2026-12-20');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      kind: 'expense',
      amountCents: 3000,
      fromPocketId: null,
      toPocketId: null,
      fixedExpenseId: gym.id,
    });
    expect(freeBalance(drafts.map(draftToMovement))).toBe(-3000);
  });

  it('D3: pocket holds less than the amount -> what it holds from the pocket + the rest from the free balance', () => {
    // Pocket 20 EUR, payment 30 EUR.
    const gym = fixed(12, 3000, { frequency: 'every_4_weeks', category: 'health' });
    const drafts = fixedCostPayment(gym, FIXED_POCKET, 2000, '2026-12-20');
    expect(drafts).toHaveLength(2);
    const fromPocket = drafts.find((d) => d.fromPocketId === FIXED_POCKET);
    const fromFree = drafts.find((d) => d.fromPocketId === null);
    expect(fromPocket).toMatchObject({
      kind: 'expense',
      amountCents: 2000,
      fixedExpenseId: gym.id,
    });
    expect(fromFree).toMatchObject({ kind: 'expense', amountCents: 1000, fixedExpenseId: gym.id });
    for (const d of drafts) {
      expect(d.date).toBe('2026-12-20');
      expect(d.category).toBe('health');
    }
  });

  it('D3: pocket holds exactly the amount -> a single expense, no part of 0', () => {
    const drafts = fixedCostPayment(PHONE, FIXED_POCKET, 20000, '2026-12-12');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ amountCents: 20000, fromPocketId: FIXED_POCKET });
  });

  it('D3: AMBIGUOUS - a negative pocket balance is treated as empty (all from the free balance)', () => {
    // AMBIGUOUS: D3 says a negative pocket is inconsistent data and does not say what a payment
    // does then. Literal reading: the pocket holds nothing, so the whole amount comes out of the
    // free balance, and no draft takes a negative amount from the pocket.
    const drafts = fixedCostPayment(PHONE, FIXED_POCKET, -5000, '2026-12-12');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ amountCents: 20000, fromPocketId: null });
  });

  it('D3/R9: property - parts add up to the amount, the pocket part never exceeds the pocket (250 cases)', () => {
    forSeeds(8000, (rnd) => {
      const amount = int(rnd, 1, 200000);
      const pocket = int(rnd, 0, 250000);
      const f = fixed(20, amount, { frequency: rnd() < 0.5 ? 'monthly' : 'every_4_weeks' });
      const drafts = fixedCostPayment(f, FIXED_POCKET, pocket, '2026-12-05');
      const total = drafts.reduce((s, d) => s + d.amountCents, 0);
      const fromPocket = drafts
        .filter((d) => d.fromPocketId === FIXED_POCKET)
        .reduce((s, d) => s + d.amountCents, 0);
      expectEq(total, amount, 'total paid');
      expectEq(fromPocket, Math.min(amount, pocket), 'taken from the pocket');
      if (drafts.length < 1 || drafts.length > 2) throw new Error('expected 1 or 2 expenses');
      for (const d of drafts) {
        if (d.amountCents <= 0) throw new Error('a part of 0 was not left out');
        if (d.kind !== 'expense') throw new Error('not an expense');
      }
    });
  });
});

describe('checkPlan (R23)', () => {
  it('R23: last salary 2,000 EUR, fixed 900 EUR -> "45 % of your salary", maximum savings 55 %', () => {
    const check = checkPlan(200000, 90000, 20);
    expect(check).not.toBeNull();
    expect(check?.fixedPercent).toBe(45);
    expect(check?.maxSavingsPercent).toBe(55);
    expect(check?.ok).toBe(true);
  });

  it('R23: I enter 60 % -> not saved', () => {
    const check = checkPlan(200000, 90000, 60);
    expect(check?.ok).toBe(false);
    expect(check?.maxSavingsPercent).toBe(55);
  });

  it('R23: exactly the maximum (55 %) is accepted - fixed + savings = 100 %', () => {
    expect(checkPlan(200000, 90000, 55)?.ok).toBe(true);
  });

  it('R23: one point over the maximum (56 %) is rejected', () => {
    expect(checkPlan(200000, 90000, 56)?.ok).toBe(false);
  });

  it('R23: no salary recorded yet -> nothing can be checked (null)', () => {
    expect(checkPlan(null, 90000, 20)).toBeNull();
  });

  it('R23: adding a fixed cost that pushes it over 100 % tells the new maximum (fixed 1,500 EUR of 2,000 -> 25 %)', () => {
    const check = checkPlan(200000, 150000, 30);
    expect(check?.fixedPercent).toBe(75);
    expect(check?.maxSavingsPercent).toBe(25);
    expect(check?.ok).toBe(false);
  });

  it('R23: the maximum is a whole number that still fits (fixed 1,000 of 3,000 = 33.33 % -> max 66 %, not 67 %)', () => {
    const check = checkPlan(300000, 100000, 66);
    expect(check?.fixedPercent).toBe(33);
    expect(check?.maxSavingsPercent).toBe(66);
    expect(check?.ok).toBe(true);
    expect(checkPlan(300000, 100000, 67)?.ok).toBe(false);
  });

  it('R23: no fixed costs -> 0 %, maximum 100 %, 100 % savings accepted', () => {
    const check = checkPlan(200000, 0, 100);
    expect(check?.fixedPercent).toBe(0);
    expect(check?.maxSavingsPercent).toBe(100);
    expect(check?.ok).toBe(true);
  });

  it('R23: fixed costs equal to the salary -> maximum 0 %, 0 % accepted, 1 % rejected', () => {
    expect(checkPlan(200000, 200000, 0)?.ok).toBe(true);
    expect(checkPlan(200000, 200000, 0)?.maxSavingsPercent).toBe(0);
    expect(checkPlan(200000, 200000, 1)?.ok).toBe(false);
  });

  it('R23: AMBIGUOUS - fixed costs above the salary -> maximum 0 %, nothing can be saved', () => {
    // AMBIGUOUS: R23 does not say what happens when the fixed costs alone exceed 100 % of the
    // salary. Literal reading: fixed % + savings % > 100 % for any savings %, so ok is false
    // (even for 0 %) and the maximum is floored at 0 rather than negative.
    const check = checkPlan(80000, 90000, 0);
    expect(check?.maxSavingsPercent).toBe(0);
    expect(check?.ok).toBe(false);
  });

  it('R23: property - ok exactly when savings % + fixed % <= 100 %, and max is the highest whole % that fits (250 cases)', () => {
    forSeeds(9000, (rnd) => {
      const salary = int(rnd, 1, 800000);
      const fixedCents = int(rnd, 0, salary); // fixed costs within the salary
      const percent = int(rnd, 0, 100);
      const check = checkPlan(salary, fixedCents, percent);
      if (check === null) throw new Error('null with a salary');
      // integer arithmetic: percent x salary + 100 x fixed <= 100 x salary
      const fits = (p: number) => p * salary + 100 * fixedCents <= 100 * salary;
      expectEq(check.ok, fits(percent), 'ok');
      if (!fits(check.maxSavingsPercent))
        throw new Error(`max ${check.maxSavingsPercent} does not fit`);
      if (check.maxSavingsPercent < 100 && fits(check.maxSavingsPercent + 1)) {
        throw new Error(`max ${check.maxSavingsPercent} is not the highest that fits`);
      }
      expectEq(check.ok, percent <= check.maxSavingsPercent, 'ok consistent with max');
    });
  });
});
