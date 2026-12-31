/** What the first screen shows. It reads through `data/` and asks `domain/` for every result. */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listFixedExpenses } from '@/data/fixedExpenses';
import { listFixedPayments } from '@/data/fixedPayments';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { budgetsSummary } from '@/domain/budgets';
import { homePace, homeSummary, rowsOfCycle, type HomeSummary } from '@/domain/home';
import { paceChart, type Pace, type PaceChart } from '@/domain/pace';
import { upcomingPayments, type UpcomingPayment } from '@/domain/upcoming';

import { balanceStart, loadMovements, type RowsData } from '../movements/movementUseCases';
import { today } from '../shared/today';

/** The rows are only those of the current cycle (R15). */
export interface HomeData extends HomeSummary, RowsData {
  /** R20: `null` before the first salary. */
  pace: { pace: Pace; chart: PaceChart } | null;
  /** R29: in the order in which they are shown. */
  upcoming: UpcomingPayment[];
}

export async function loadHome(db: Db): Promise<HomeData> {
  const cycles = await listCycles(db);
  const movements = await listMovements(db);
  const pockets = await listPockets(db);
  const startDate = await balanceStart(db);
  const lists = await loadMovements(db);
  const summary = homeSummary({ cycles, movements, pockets, startDate });
  const { canSpendCents } = summary;
  const pace = homePace({ cycles, movements, canSpendCents, today: today() });
  return {
    ...summary,
    pace: pace && { pace, chart: paceChart(pace) },
    upcoming: upcomingPayments({
      fixedExpenses: await listFixedExpenses(db),
      fixedPayments: await listFixedPayments(db),
      budgets: budgetsSummary(pockets, movements, startDate).open,
      today: today(),
    }),
    ...lists,
    rows: rowsOfCycle(lists.rows, cycles),
  };
}
