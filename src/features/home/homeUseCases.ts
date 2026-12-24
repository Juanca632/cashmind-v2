/** What the first screen shows. It reads through `data/` and asks `domain/` for every result. */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { listPockets } from '@/data/pockets';
import { homeSummary, rowsOfCycle, type HomeSummary } from '@/domain/home';

import { balanceStart, loadMovements, type RowsData } from '../movements/movementUseCases';

/** The rows are only those of the current cycle (R15). */
export interface HomeData extends HomeSummary, RowsData {}

export async function loadHome(db: Db): Promise<HomeData> {
  const cycles = await listCycles(db);
  const lists = await loadMovements(db);
  return {
    ...homeSummary({
      cycles,
      movements: await listMovements(db),
      pockets: await listPockets(db),
      startDate: await balanceStart(db),
    }),
    ...lists,
    rows: rowsOfCycle(lists.rows, cycles),
  };
}
