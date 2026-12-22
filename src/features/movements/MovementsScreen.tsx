import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/data/useDb';
import { totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { formatEuros } from '@/domain/money';
import type { Movement } from '@/domain/types';

import { colors } from '../colors';
import { CATEGORY_LABELS } from '../shared/labels';
import { KIND_LABELS } from './labels';
import { loadMovements } from './movementUseCases';
import { formatDate } from '../shared/today';

type Data = Awaited<ReturnType<typeof loadMovements>>;

/**
 * The total balance and every movement, most recent first.
 * Forms open with `navigate`, not `push`, so that a double tap does not open two.
 */
export function MovementsScreen() {
  const db = useDb();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);

  // Runs on the first visit and every time the form closes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadMovements(db).then(
        (loaded) => active && setData(loaded),
        (e: unknown) => active && setError(e),
      );
      return () => {
        active = false;
      };
    }, [db]),
  );

  if (error) throw error;
  if (!data) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.balanceLabel}>Balance</Text>
        <Text style={styles.balance}>{formatEuros(data.balanceCents)}</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.plan}
          onPress={() => router.navigate('/plan')}
        >
          <Text style={styles.planText}>Plan</Text>
        </Pressable>
      </View>
      <FlatList
        data={data.movements}
        keyExtractor={(movement) => String(movement.id)}
        renderItem={({ item }) => <MovementRow movement={item} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>No movements yet. Record your first one.</Text>
        }
      />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          style={styles.add}
          onPress={() => router.navigate('/movements/new')}
        >
          <Text style={styles.addText}>Add movement</Text>
        </Pressable>
      </View>
    </View>
  );
}

function MovementRow({ movement }: { movement: Movement }) {
  const { id, kind, category, note, date } = movement;
  // The balance of this movement alone: positive when money comes in (D3).
  const signedCents = totalBalance([movement], EARLIEST_DATE);
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.row}
      onPress={() => router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } })}
    >
      <View style={styles.rowText}>
        <Text style={styles.title}>
          {category ? `${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}` : KIND_LABELS[kind]}
        </Text>
        {note ? (
          <Text style={styles.detail} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
        <Text style={styles.detail}>{formatDate(date)}</Text>
      </View>
      <Text style={[styles.amount, signedCents > 0 && styles.moneyIn]}>
        {formatEuros(signedCents, { sign: true })}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { padding: 24, alignItems: 'center', backgroundColor: colors.surface },
  balanceLabel: { fontSize: 16, color: colors.textMuted },
  balance: { fontSize: 40, fontWeight: 'bold', color: colors.text },
  plan: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 24 },
  planText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  list: { paddingHorizontal: 16 },
  empty: { paddingVertical: 48, textAlign: 'center', fontSize: 16, color: colors.textMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowText: { flex: 1, gap: 2 },
  title: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  amount: { fontSize: 16, fontWeight: '600', color: colors.text },
  moneyIn: { color: colors.moneyIn },
  footer: { paddingHorizontal: 16, paddingTop: 12 },
  add: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  addText: { fontSize: 18, fontWeight: '600', color: colors.onPrimary },
});
