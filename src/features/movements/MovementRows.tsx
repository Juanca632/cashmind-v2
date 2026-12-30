/** The rows of a list of movements, shared by the first screen and the full list. */
import { router } from 'expo-router';

import { totalBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { budgetPaymentExpense, type BudgetPayment } from '@/domain/budgets';
import { paymentExpense } from '@/domain/fixedPayments';
import { formatEuros } from '@/domain/money';
import type { ListRow } from '@/domain/movementList';
import type { FixedPayment, Movement, Pocket } from '@/domain/types';

import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import type { IconName } from '../ui/Icon';
import { Row } from '../ui/Row';
import { KIND_ICONS, KIND_LABELS } from './labels';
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

interface MovementRowProps {
  row: ListRow;
  data: RowsData;
  /** For a list that already says the day above its rows. */
  hideDate?: boolean;
}

/** One row of a list of movements. It opens its form, except the money set aside. */
export function MovementRow({ row, data, hideDate }: MovementRowProps) {
  switch (row.type) {
    case 'movement':
      return row.movement.kind === 'transfer' ? (
        <MoveRow movement={row.movement} pockets={data.pockets} hideDate={hideDate} />
      ) : (
        <PlainRow movement={row.movement} pockets={data.pockets} hideDate={hideDate} />
      );
    case 'budgetPayment':
      return (
        <BudgetPaymentRow
          payment={row.payment}
          name={data.pockets.get(row.payment.budgetId)?.name}
          hideDate={hideDate}
        />
      );
    case 'payment':
      return (
        <PaymentRow
          payment={row.payment}
          name={data.names.get(row.payment.fixedExpenseId)}
          hideDate={hideDate}
        />
      );
    case 'setAside':
      // It follows its salary, so it does not open anything (FR-013).
      return <FixedRow title="Set aside for fixed costs" {...row} hideDate={hideDate} />;
  }
}

/** Money set aside that cannot be changed from the list. */
function FixedRow({
  title,
  date,
  amountCents,
  hideDate,
}: { title: string; hideDate?: boolean } & Pick<Movement, 'date' | 'amountCents'>) {
  return (
    <Row
      icon="swap"
      tint="savings"
      title={title}
      details={[!hideDate && formatDate(date)]}
      amount={formatEuros(amountCents)}
      amountColor="textMuted"
    />
  );
}

const openMovement = (id: number) =>
  router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } });

interface PlainRowProps {
  movement: Movement;
  pockets: Map<number, Pocket>;
  hideDate?: boolean;
}

/** R11, R16: money moved to or from a pocket. Without a sign: the balance does not change. */
function MoveRow({ movement, pockets, hideDate }: PlainRowProps) {
  const { id, amountCents, fromPocketId, toPocketId, note, date } = movement;
  const pocket = pockets.get((toPocketId ?? fromPocketId)!);
  if (pocket?.type === 'budget') {
    // It is changed only from the budget.
    const title = toPocketId === null ? 'Back from' : 'Set aside for';
    return (
      <FixedRow
        title={`${title} ${pocket.name}`}
        date={date}
        amountCents={amountCents}
        hideDate={hideDate}
      />
    );
  }
  return (
    <Row
      icon="swap"
      tint="savings"
      title={`${toPocketId === null ? 'Taken from' : 'Moved to'} ${pocket?.name}`}
      details={[note, !hideDate && formatDate(date)]}
      amount={formatEuros(amountCents)}
      amountColor="textMuted"
      onPress={() => openMovement(id)}
    />
  );
}

function PlainRow({ movement, pockets, hideDate }: PlainRowProps) {
  const { id, kind, category, fromPocketId, toPocketId } = movement;
  return (
    <MoneyRow
      icon={category ? CATEGORY_ICONS[category] : KIND_ICONS[kind]}
      title={category ? `${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}` : KIND_LABELS[kind]}
      subtitle={
        fromPocketId !== null
          ? `Paid from ${pockets.get(fromPocketId)?.name}`
          : toPocketId !== null
            ? pockets.get(toPocketId)?.name
            : undefined
      }
      movement={movement}
      hideDate={hideDate}
      onPress={() => openMovement(id)}
    />
  );
}

/** FR-008: a single row with the full amount, wherever its money came from. */
function PaymentRow({
  payment,
  name = 'Fixed cost',
  hideDate,
}: {
  payment: FixedPayment;
  name?: string;
  hideDate?: boolean;
}) {
  return (
    <MoneyRow
      icon={CATEGORY_ICONS[payment.category]}
      title={name}
      subtitle={`Fixed cost · ${CATEGORY_LABELS[payment.category]}`}
      movement={paymentExpense(payment)}
      hideDate={hideDate}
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
  hideDate,
}: {
  payment: BudgetPayment;
  name?: string;
  hideDate?: boolean;
}) {
  return (
    <MoneyRow
      icon={CATEGORY_ICONS[payment.category]}
      title={`${KIND_LABELS.expense} · ${CATEGORY_LABELS[payment.category]}`}
      subtitle={`Paid from ${name}`}
      movement={budgetPaymentExpense(payment)}
      hideDate={hideDate}
      onPress={() =>
        router.navigate({
          pathname: '/budgets/[id]/payment',
          params: { id: String(payment.budgetId) },
        })
      }
    />
  );
}

interface MoneyRowProps {
  icon: IconName;
  title: string;
  subtitle?: string;
  movement: Movement;
  hideDate?: boolean;
  onPress: () => void;
}

function MoneyRow({ icon, title, subtitle, movement, hideDate, onPress }: MoneyRowProps) {
  const { note, date } = movement;
  // The balance of this movement alone: positive when money comes in (D3).
  const signedCents = totalBalance([movement], EARLIEST_DATE);
  const comesIn = signedCents > 0;
  return (
    <Row
      icon={icon}
      tint={comesIn ? 'income' : 'expense'}
      title={title}
      details={[subtitle, note, !hideDate && formatDate(date)]}
      amount={formatEuros(signedCents, { sign: true })}
      amountColor={comesIn ? 'income' : 'text'}
      onPress={onPress}
    />
  );
}
