import { useState } from 'react';

import { useDb } from '@/data/useDb';
import type { BudgetPayment } from '@/domain/budgets';
import { splitPayment } from '@/domain/fixedPayments';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { CATEGORIES, type Category, type Pocket } from '@/domain/types';

import {
  DateField,
  DestructiveButton,
  FormScreen,
  NotSaved,
  Options,
  PrimaryButton,
  TextField,
} from '../shared/formControls';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { effectText } from '../shared/preview';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { today, toLocalDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { Note } from '../ui/Card';
import { confirm } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { showToast } from '../ui/Toast';
import {
  editBudgetPayment,
  payBudget,
  previewBudgetPayment,
  removeBudgetPayment,
} from './budgetUseCases';

interface Props {
  budget: Pocket;
  /** What the budget holds, or held before its payment. */
  setAsideCents: number;
  /** The payment to correct; without it, the form pays the budget. */
  payment?: BudgetPayment;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** R16: pays a budget, or corrects its payment. */
export function BudgetPaymentForm({ budget, setAsideCents, payment, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [amount, setAmount] = useState(centsToInput(payment?.amountCents ?? setAsideCents));
  const [date, setDate] = useState(payment?.date ?? today());
  const [category, setCategory] = useState<Category | null>(payment?.category ?? null);
  const [note, setNote] = useState(payment?.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});

  const typedCents = parseEuros(amount);

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const fields = { kind: 'expense', amountCents, date, category } as const;
    const found = validateMovement(fields, today(), firstDate);
    setErrors(found);
    if (amountCents === null || category === null || Object.keys(found).length > 0) return false;

    const changes = { amountCents, date, category, note };
    if (!payment) {
      await payBudget(db, budget.id, changes);
      haptics.saved();
      showToast(paidText(budget.name, amountCents, setAsideCents));
      return true;
    }
    const preview = await previewBudgetPayment(db, budget.id, changes);
    if (preview.previousCycle) {
      const accepted = await confirm({
        title: 'Change a previous cycle?',
        message: `${effectText(preview)} Continue?`,
        action: 'Continue',
      });
      if (!accepted) return false;
    }
    await editBudgetPayment(db, budget.id, changes);
    haptics.saved();
    showToast('Payment saved.');
    return true;
  }

  async function remove(): Promise<boolean> {
    const preview = await previewBudgetPayment(db, budget.id, null);
    const accepted = await confirm({
      title: 'Delete this payment?',
      message: `${budget.name} opens again with ${formatEuros(setAsideCents)}. ${effectText(preview)}`,
      action: 'Delete',
      destructive: true,
    });
    if (!accepted) return false;
    await removeBudgetPayment(db, budget.id);
    haptics.deleted();
    showToast(`Payment deleted. ${budget.name} is open again.`);
    return true;
  }

  return (
    <FormScreen title={payment ? `Payment of ${budget.name}` : `Pay ${budget.name}`}>
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={(text) => {
          setAmount(text);
          setErrors(without(errors, 'amount'));
        }}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={errors.amount && 'Enter an amount above 0, with at most 2 decimals.'}
      />
      <WhereFrom amountCents={typedCents} setAsideCents={setAsideCents} />
      <Options
        label="Category"
        options={CATEGORIES}
        labels={CATEGORY_LABELS}
        icons={CATEGORY_ICONS}
        selected={category}
        onSelect={(chosen) => {
          setCategory(chosen);
          setErrors(without(errors, 'category'));
        }}
        error={errors.category && 'Choose a category.'}
      />
      <DateField
        label="Date"
        value={date}
        onChange={(chosen) => {
          setDate(chosen);
          setErrors(without(errors, 'date'));
        }}
        minimumDate={toLocalDate(firstDate)}
        maximumDate={new Date()}
        error={dateErrorText(errors.date, firstDate)}
      />
      <TextField
        label="Note (optional)"
        accessibilityLabel="Note"
        value={note}
        onChangeText={setNote}
      />
      {Object.keys(errors).length > 0 ? <NotSaved /> : null}
      <PrimaryButton
        title={payment ? 'Save' : typedCents === null ? 'Pay' : `Pay ${formatEuros(typedCents)}`}
        disabled={busy}
        onPress={() => run(save)}
      />
      {payment ? (
        <DestructiveButton title="Delete" disabled={busy} onPress={() => run(remove)} />
      ) : null}
    </FormScreen>
  );
}

/** R16: "Birthday gift is paid. 10 € are back in your free balance." */
function paidText(name: string, amountCents: number, setAsideCents: number): string {
  const { fromFreeCents, releasedCents } = splitPayment(amountCents, setAsideCents);
  const paid = `${name} is paid.`;
  if (releasedCents > 0)
    return `${paid} ${formatEuros(releasedCents)} are back in your free balance.`;
  if (fromFreeCents > 0)
    return `${paid} ${formatEuros(fromFreeCents)} came out of your free balance.`;
  return paid;
}

/** R16: what the budget pays, and what happens with the difference. It changes while I write. */
function WhereFrom({
  amountCents,
  setAsideCents,
}: {
  amountCents: number | null;
  setAsideCents: number;
}) {
  const split = amountCents === null ? null : splitPayment(amountCents, setAsideCents);
  if (split && split.fromFreeCents > 0) {
    return (
      <Note tint="budget" title={`${formatEuros(split.fromFreeCents)} more than you set aside`}>
        {formatEuros(split.fromPocketCents)} come from the budget and{' '}
        {formatEuros(split.fromFreeCents)} from your free balance.
      </Note>
    );
  }
  return (
    <AppText color="textMuted">
      {formatEuros(setAsideCents)} set aside.{' '}
      {split && split.releasedCents > 0
        ? `${formatEuros(split.releasedCents)} go back to your free balance.`
        : 'What is left goes back to your free balance, and anything above comes out of it.'}
    </AppText>
  );
}
