/** What the screen of spending by category shows (R14, R22). */
import { listCycles } from '@/data/cycles';
import type { Db } from '@/data/db';
import { listMovements } from '@/data/movements';
import { cycleSpending, type CycleSpending } from '@/domain/categories';

import { balanceStart } from '../movements/movementUseCases';

export async function loadSpending(db: Db): Promise<CycleSpending> {
  return cycleSpending({
    cycles: await listCycles(db),
    movements: await listMovements(db),
    startDate: await balanceStart(db),
  });
}
