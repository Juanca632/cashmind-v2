import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CategorySpending } from '@/domain/categories';
import { formatEuros } from '@/domain/money';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { CATEGORY_LABELS } from '../shared/labels';
import { MAX_TEXT_SCALE } from '../shared/textScale';
import { formatDate } from '../shared/today';
import { loadSpending } from './spendingUseCases';

/** R14, R22: what I have spent this cycle in each category, the largest first. */
export function SpendingScreen() {
  const insets = useSafeAreaInsets();
  const { data } = useLoaded(loadSpending);

  if (!data) return null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      <View style={styles.summary}>
        <Text
          style={styles.total}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
        >
          {formatEuros(data.totalCents)}
        </Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.detail}>
          Spent since {formatDate(data.since)}, fixed costs included
        </Text>
      </View>
      {data.rows.length === 0 ? (
        <Text style={styles.empty}>Nothing spent yet</Text>
      ) : (
        <View style={styles.list}>
          {data.rows.map((row) => (
            <CategoryRow key={row.category} row={row} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function CategoryRow({ row: { category, amountCents, share } }: { row: CategorySpending }) {
  return (
    <View accessible style={styles.row}>
      <View style={styles.line}>
        <Text style={styles.name}>{CATEGORY_LABELS[category]}</Text>
        {/* It shrinks instead of breaking in the middle of a number. */}
        <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
          {formatEuros(amountCents)}
        </Text>
      </View>
      {share !== null ? (
        <View testID={`bar-${category}`} style={[styles.bar, { width: `${share * 100}%` }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  summary: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    gap: 4,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  total: { fontSize: 40, fontWeight: 'bold', color: colors.text },
  detail: { fontSize: 16, textAlign: 'center', color: colors.textMuted },
  empty: { paddingVertical: 48, textAlign: 'center', fontSize: 16, color: colors.textMuted },
  list: { paddingHorizontal: 16, paddingTop: 20, gap: 20 },
  row: { gap: 8 },
  // With large text, a long amount goes below the name.
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  name: { fontSize: 16, color: colors.text },
  amount: {
    marginLeft: 'auto',
    maxWidth: '100%',
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  // A tiny category can still be seen.
  bar: { height: 10, minWidth: 4, borderRadius: 4, backgroundColor: colors.primary },
});
