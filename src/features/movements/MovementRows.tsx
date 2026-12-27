/** The rows of a list of movements, shared by the first screen and the full list. */
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { budgetPaymentExpense, type BudgetPayment } from '@/domain/budgets';
import { paymentExpense } from '@/domain/fixedPayments';
import { formatEuros } from '@/domain/money';
import type { ListRow } from '@/domain/movementList';
import type { FixedPayment, Movement, Pocket } from '@/domain/types';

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
    case 'budgetPayment':
      return `budget-payment-${row.payment.budgetId}`;
    case 'setAside':
      return `set-aside-${row.cycleId}`;
  }
}

/** One row of a list of movements. It opens its form, except the money set aside. */
export function MovementRow({ row, data }: { row: ListRow; data: RowsData }) {
  switch (row.type) {
    case 'movement':
      return row.movement.kind === 'transfer' ? (
        <MoveRow movement={row.movement} pockets={data.pockets} />
      ) : (
        <PlainRow movement={row.movement} pockets={data.pockets} />
      );
    case 'budgetPayment':
      return (
        <BudgetPaymentRow
          payment={row.payment}
          name={data.pockets.get(row.payment.budgetId)?.name}
        />
      );
    case 'payment':
      return <PaymentRow payment={row.payment} name={data.names.get(row.payment.fixedExpenseId)} />;
    case 'setAside':
      // It follows its salary, so it does not open anything (FR-013).
      return <FixedRow title="Set aside for fixed costs" {...row} />;
  }
}

/** Money set aside that cannot be changed from the list. */
function FixedRow({
  title,
  date,
  amountCents,
}: { title: string } & Pick<Movement, 'date' | 'amountCents'>) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{formatDate(date)}</Text>
      </View>
      <Text style={[styles.amount, styles.setAside]}>{formatEuros(amountCents)}</Text>
    </View>
  );
}

const openMovement = (id: number) =>
  router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } });

interface PlainRowProps {
  movement: Movement;
  pockets: Map<number, Pocket>;
}

/** R11, R16: money moved to or from a pocket. Without a sign: the balance does not change. */
function MoveRow({ movement, pockets }: PlainRowProps) {
  const { id, amountCents, fromPocketId, toPocketId, note, date } = movement;
  const pocket = pockets.get((toPocketId ?? fromPocketId)!);
  if (pocket?.type === 'budget') {
    // It is changed only from the budget.
    const title = toPocketId === null ? 'Back from' : 'Set aside for';
    return <FixedRow title={`${title} ${pocket.name}`} date={date} amountCents={amountCents} />;
  }
  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={() => openMovement(id)}>
      <View style={styles.rowText}>
        <Text style={styles.title}>
          {toPocketId === null ? 'Taken from' : 'Moved to'} {pocket?.name}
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

function PlainRow({ movement, pockets }: PlainRowProps) {
  const { id, kind, category, fromPocketId, toPocketId } = movement;
  return (
    <PressableRow
      title={category ? `${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}` : KIND_LABELS[kind]}
      subtitle={
        fromPocketId !== null
          ? `Paid from ${pockets.get(fromPocketId)?.name}`
          : toPocketId !== null
            ? pockets.get(toPocketId)?.name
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

/** R16: a single row with the full amount, wherever its money came from. */
function BudgetPaymentRow({
  payment,
  name = 'a budget',
}: {
  payment: BudgetPayment;
  name?: string;
}) {
  return (
    <PressableRow
      title={`${KIND_LABELS.expense} · ${CATEGORY_LABELS[payment.category]}`}
      subtitle={`Paid from ${name}`}
      movement={budgetPaymentExpense(payment)}
      onPress={() =>
        router.navigate({
          pathname: '/budgets/[id]/payment',
          params: { id: String(payment.budgetId) },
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
