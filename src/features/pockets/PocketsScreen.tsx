import { View } from 'react-native';

import type { Db } from '@/data/db';

import { BudgetsSection } from '../budgets/BudgetsSection';
import { loadBudgets } from '../budgets/budgetUseCases';
import { useLoaded } from '../cycle/useLoaded';
import { CycleGoal, ClosedPockets, SavingsSection } from '../savings/SavingsSection';
import { loadSavings } from '../savings/savingsUseCases';
import { Tile, Tiles } from '../shared/Tiles';
import { ScrollScreen, TabHeader } from '../ui/Screen';
import { themed } from '../ui/ThemeProvider';

const load = async (db: Db) => ({ savings: await loadSavings(db), budgets: await loadBudgets(db) });

/** "in 3 pockets"; nothing without any: the list below says how to start. */
const countText = (count: number, one: string) =>
  count === 0 ? undefined : `in ${count} ${one}${count === 1 ? '' : 's'}`;

/** All the money I set aside myself: savings and budgets, each with its total (R10). */
export function PocketsScreen() {
  const styles = useStyles();
  const { data, reload } = useLoaded(load);

  return (
    <View style={styles.screen}>
      <TabHeader title="Pockets" />
      {data ? (
        <ScrollScreen>
          <Tiles>
            <Tile
              title="Total savings"
              amountCents={data.savings.totalCents}
              detail={countText(data.savings.open.length, 'pocket')}
            />
            <Tile
              title="Total in budgets"
              amountCents={data.budgets.totalCents}
              detail={countText(data.budgets.open.length, 'budget')}
            />
          </Tiles>
          <CycleGoal cycle={data.savings.cycle} onChanged={reload} />
          <SavingsSection data={data.savings} />
          <BudgetsSection data={data.budgets} />
          <ClosedPockets closed={data.savings.closed} />
        </ScrollScreen>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
}));
