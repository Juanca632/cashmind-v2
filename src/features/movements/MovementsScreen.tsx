import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { paymentExpense } from '@/domain/fixedPayments';
import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import type { ListRow } from '@/domain/movementList';
import type { FixedPayment, Movement } from '@/domain/types';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { setSavingsDone } from '../savings/savingsUseCases';
import { KIND_LABELS } from './labels';
import { loadMovements, type MovementsData } from './movementUseCases';

/**
 * The total balance and every movement, most recent first.
 * Forms open with `navigate`, not `push`, so that a double tap does not open two.
 */
export function MovementsScreen() {
  const insets = useSafeAreaInsets();
  const { data, reload } = useLoaded(loadMovements);

  if (!data) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.balanceLabel}>Balance</Text>
        <Text style={styles.balance}>{formatEuros(data.balanceCents)}</Text>
        <View style={styles.links}>
          <HeaderLink title="Plan" onPress={() => router.navigate('/plan')} />
          <HeaderLink title="Savings" onPress={() => router.navigate('/savings')} />
        </View>
      </View>
      {data.savings && data.savings.pendingCents > 0 ? (
        <SavingsReminder pendingCents={data.savings.pendingCents} onDone={reload} />
      ) : null}
      <FlatList
        data={data.rows}
        keyExtractor={rowKey}
        renderItem={({ item }) => <Row row={item} data={data} />}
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

function HeaderLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.link} onPress={onPress}>
      <Text style={styles.linkText}>{title}</Text>
    </Pressable>
  );
}

/** R11: while something is pending, the app reminds me. */
function SavingsReminder({
  pendingCents,
  onDone,
}: {
  pendingCents: number;
  onDone: () => Promise<unknown>;
}) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function done(): Promise<boolean> {
    await setSavingsDone(db, true);
    await onDone();
    return false;
  }

  return (
    <View style={styles.reminder}>
      <Text style={styles.title}>{formatEuros(pendingCents)} still to save this cycle</Text>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={styles.link}
        onPress={() => run(done)}
      >
        <Text style={styles.linkText}>Done for this cycle</Text>
      </Pressable>
    </View>
  );
}

function rowKey(row: ListRow): string {
  switch (row.type) {
    case 'movement':
      return `movement-${row.movement.id}`;
    case 'payment':
      return `payment-${row.payment.id}`;
    case 'setAside':
      return `set-aside-${row.cycleId}`;
  }
}

function Row({ row, data }: { row: ListRow; data: MovementsData }) {
  switch (row.type) {
    case 'movement':
      return row.movement.kind === 'transfer' ? (
        <MoveRow movement={row.movement} names={data.pocketNames} />
      ) : (
        <MovementRow movement={row.movement} names={data.pocketNames} />
      );
    case 'payment':
      return <PaymentRow payment={row.payment} name={data.names.get(row.payment.fixedExpenseId)} />;
    case 'setAside':
      // It follows its salary, so it does not open anything (FR-013).
      return (
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.title}>Set aside for fixed costs</Text>
            <Text style={styles.detail}>{formatDate(row.date)}</Text>
          </View>
          <Text style={[styles.amount, styles.setAside]}>{formatEuros(row.amountCents)}</Text>
        </View>
      );
  }
}

const openMovement = (id: number) =>
  router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } });

interface MovementRowProps {
  movement: Movement;
  /** The name of each pocket. */
  names: Map<number, string>;
}

/** R11: money moved to or from savings. Without a sign, because the balance does not change. */
function MoveRow({ movement, names }: MovementRowProps) {
  const { id, amountCents, fromPocketId, toPocketId, note, date } = movement;
  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={() => openMovement(id)}>
      <View style={styles.rowText}>
        <Text style={styles.title}>
          {toPocketId === null
            ? `Taken from ${names.get(fromPocketId!)}`
            : `Moved to ${names.get(toPocketId)}`}
        </Text>
        {note ? (
          <Text style={styles.detail} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
        <Text style={styles.detail}>{formatDate(date)}</Text>
      </View>
      <Text style={[styles.amount, styles.setAside]}>{formatEuros(amountCents)}</Text>
    </Pressable>
  );
}

function MovementRow({ movement, names }: MovementRowProps) {
  const { id, kind, category, fromPocketId } = movement;
  return (
    <PressableRow
      title={category ? `${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}` : KIND_LABELS[kind]}
      subtitle={fromPocketId === null ? undefined : `Paid from ${names.get(fromPocketId)}`}
      movement={movement}
      onPress={() => openMovement(id)}
    />
  );
}

/** FR-008: a single row with the full amount, wherever its money came from. */
function PaymentRow({ payment, name = 'Fixed cost' }: { payment: FixedPayment; name?: string }) {
  return (
    <PressableRow
      title={name}
      subtitle={`Fixed cost · ${CATEGORY_LABELS[payment.category]}`}
      movement={paymentExpense(payment)}
      onPress={() =>
        router.navigate({
          pathname: '/movements/payment/[id]',
          params: { id: String(payment.id) },
        })
      }
    />
  );
}

interface PressableRowProps {
  title: string;
  subtitle?: string;
  movement: Movement;
  onPress: () => void;
}

function PressableRow({ title, subtitle, movement, onPress }: PressableRowProps) {
  const { note, date } = movement;
  // The balance of this movement alone: positive when money comes in (D3).
  const signedCents = totalBalance([movement], EARLIEST_DATE);
  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={onPress}>
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.detail}>{subtitle}</Text> : null}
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
  links: { flexDirection: 'row' },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 24 },
  reminder: { paddingTop: 12, alignItems: 'center' },
  linkText: { fontSize: 16, fontWeight: '600', color: colors.primary },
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
  setAside: { color: colors.textMuted },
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
