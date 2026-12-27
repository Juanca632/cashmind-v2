import type { Db } from '@/data/db';

import { BudgetsSection } from '../budgets/BudgetsSection';
import { loadBudgets } from '../budgets/budgetUseCases';
import { useLoaded } from '../cycle/useLoaded';
import { ClosedPockets, SavingsSection } from '../savings/SavingsSection';
import { loadSavings } from '../savings/savingsUseCases';
import { FormScreen } from '../shared/formControls';

const load = async (db: Db) => ({ savings: await loadSavings(db), budgets: await loadBudgets(db) });

/** All the money I set aside myself: savings and budgets, each with its total (R10). */
export function PocketsScreen() {
  const { data, reload } = useLoaded(load);

  if (!data) return null;

  return (
    <FormScreen>
      <SavingsSection data={data.savings} onChanged={reload} />
      <BudgetsSection data={data.budgets} />
      <ClosedPockets closed={data.savings.closed} />
    </FormScreen>
  );
}
