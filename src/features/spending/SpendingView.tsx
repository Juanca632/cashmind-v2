import { router } from 'expo-router';
import { View } from 'react-native';

import type { CategorySpending } from '@/domain/categories';
import { formatEuros } from '@/domain/money';

import { useLoaded } from '../cycle/useLoaded';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Card, Empty, IconTile } from '../ui/Card';
import { ScrollScreen } from '../ui/Screen';
import { themed } from '../ui/ThemeProvider';
import { loadSpending } from './spendingUseCases';

/** R14, R22: what I have spent this cycle in each category, the largest first. */
export function SpendingView() {
  const styles = useStyles();
  const { data } = useLoaded(loadSpending);

  if (!data) return null;

  return (
    <ScrollScreen>
      <View style={styles.summary}>
        <AppText variant="label" color="textMuted">
          Spent since {formatDate(data.since)}
        </AppText>
        {/* It shrinks instead of breaking in the middle of a number. */}
        <AppText variant="figure" numberOfLines={1} adjustsFontSizeToFit>
          {formatEuros(data.totalCents)}
        </AppText>
        <AppText variant="detail" color="textMuted">
          Fixed costs and budget payments included
        </AppText>
      </View>
      {data.rows.length === 0 ? (
        <Empty
          icon="chart"
          title="Nothing spent yet"
          detail="Your expenses of this cycle will show here by category, the largest first."
        >
          <Button title="Record an expense" onPress={() => router.navigate('/movements/new')} />
        </Empty>
      ) : (
        <Card rows>
          {data.rows.map((row) => (
            <CategoryRow key={row.category} row={row} />
          ))}
        </Card>
      )}
    </ScrollScreen>
  );
}

function CategoryRow({ row: { category, amountCents, share } }: { row: CategorySpending }) {
  const styles = useStyles();
  return (
    <View accessible testID={`category-${category}`} style={styles.row}>
      <IconTile icon={CATEGORY_ICONS[category]} tint="expense" />
      <View style={styles.main}>
        <View style={styles.line}>
          <AppText variant="strong">{CATEGORY_LABELS[category]}</AppText>
          <AppText variant="amount" numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
            {formatEuros(amountCents)}
          </AppText>
        </View>
        {/* Not `ProgressBar`, where a tiny category would not be seen. */}
        {share !== null ? (
          <View style={styles.track}>
            <View testID={`bar-${category}`} style={[styles.bar, { width: `${share * 100}%` }]} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  summary: { gap: 2, paddingHorizontal: 4, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  main: { flex: 1, gap: 7 },
  // With large text, a long amount goes below the name.
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  amount: { marginLeft: 'auto', maxWidth: '100%', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.expenseTint, overflow: 'hidden' },
  bar: { height: 8, minWidth: 8, borderRadius: 4, backgroundColor: colors.expense },
}));
