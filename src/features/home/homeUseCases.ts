/** What the first screen shows. It reads through `data/` and asks `domain/` for every result. */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { homePace, homeSummary, rowsOfCycle, type HomeSummary } from '@/domain/home';
import { paceChart, type Pace, type PaceChart } from '@/domain/pace';

import { balanceStart, loadMovements, type RowsData } from '../movements/movementUseCases';
import { today } from '../shared/today';

/** The rows are only those of the current cycle (R15). */
export interface HomeData extends HomeSummary, RowsData {
  /** R20: `null` before the first salary. */
  pace: { pace: Pace; chart: PaceChart } | null;
}

export async function loadHome(db: Db): Promise<HomeData> {
  const cycles = await listCycles(db);
  const movements = await listMovements(db);
  const lists = await loadMovements(db);
  const summary = homeSummary({
    cycles,
    movements,
    pockets: await listPockets(db),
    startDate: await balanceStart(db),
  });
  const { canSpendCents } = summary;
  const pace = homePace({ cycles, movements, canSpendCents, today: today() });
  return {
    ...summary,
    pace: pace && { pace, chart: paceChart(pace) },
    ...lists,
    rows: rowsOfCycle(lists.rows, cycles),
  };
}
