/** The rows of a list of movements, shared by the first screen and the full list. */
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { paymentExpense } from '@/domain/fixedPayments';
import { formatEuros } from '@/domain/money';
import type { ListRow } from '@/domain/movementList';
import type { FixedPayment, Movement } from '@/domain/types';

import { colors } from '../colors';
import { CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import { KIND_LABELS } from './labels';
import type { RowsData } from './movementUseCases';

export function rowKey(row: ListRow): string {
  switch (row.type) {
    case 'movement':
      return `movement-${row.movement.id}`;
    case 'payment':
      return `payment-${row.payment.id}`;
    case 'setAside':
      return `set-aside-${row.cycleId}`;
  }
}

/** One row of a list of movements. It opens its form, except the money set aside. */
export function MovementRow({ row, data }: { row: ListRow; data: RowsData }) {
  switch (row.type) {
    case 'movement':
      return row.movement.kind === 'transfer' ? (
        <MoveRow movement={row.movement} names={data.pocketNames} />
      ) : (
        <PlainRow movement={row.movement} names={data.pocketNames} />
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

interface PlainRowProps {
  movement: Movement;
  /** The name of each pocket. */
  names: Map<number, string>;
}

/** R11: money moved to or from savings. Without a sign, because the balance does not change. */
function MoveRow({ movement, names }: PlainRowProps) {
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

function PlainRow({ movement, names }: PlainRowProps) {
  const { id, kind, category, fromPocketId, toPocketId } = movement;
  return (
    <PressableRow
      title={category ? `${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}` : KIND_LABELS[kind]}
      subtitle={
        fromPocketId !== null
          ? `Paid from ${names.get(fromPocketId)}`
          : toPocketId !== null
            ? names.get(toPocketId)
            : undefined
      }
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
  row: {
    flexDirection: 'row',
    // With large text, a long amount goes below the title instead of squeezing it.
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowText: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', minWidth: '50%', gap: 2 },
  title: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  amount: { marginLeft: 'auto', fontSize: 16, fontWeight: '600', color: colors.text },
  moneyIn: { color: colors.moneyIn },
  setAside: { color: colors.textMuted },
});
