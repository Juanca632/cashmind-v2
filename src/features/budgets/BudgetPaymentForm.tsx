import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import type { BudgetPayment } from '@/domain/budgets';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { CATEGORIES, type Category, type Pocket } from '@/domain/types';

import { colors } from '../colors';
import { confirm } from '../shared/confirm';
import {
  DateField,
  DestructiveButton,
  FormScreen,
  Options,
  PrimaryButton,
  TextField,
} from '../shared/formControls';
import { CATEGORY_LABELS } from '../shared/labels';
import { effectText } from '../shared/preview';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { today, toLocalDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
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

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const fields = { kind: 'expense', amountCents, date, category } as const;
    const found = validateMovement(fields, today(), firstDate);
    setErrors(found);
    if (amountCents === null || category === null || Object.keys(found).length > 0) return false;

    const changes = { amountCents, date, category, note };
    if (!payment) {
      await payBudget(db, budget.id, changes);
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
    return true;
  }

  return (
    <FormScreen>
      <View style={styles.header}>
        <Text style={styles.title}>{budget.name}</Text>
        <Text style={styles.detail}>
          {formatEuros(setAsideCents)} set aside. What is left goes back to your free balance, and
          anything above comes out of it.
        </Text>
      </View>
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={errors.amount && 'Enter an amount above 0, with at most 2 decimals.'}
      />
      <Options
        label="Category"
        options={CATEGORIES}
        labels={CATEGORY_LABELS}
        selected={category}
        onSelect={setCategory}
        error={errors.category && 'Choose a category.'}
      />
      <DateField
        label="Date"
        value={date}
        onChange={setDate}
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
      <PrimaryButton title={payment ? 'Save' : 'Pay'} disabled={busy} onPress={() => run(save)} />
      {payment ? (
        <DestructiveButton title="Delete" disabled={busy} onPress={() => run(remove)} />
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  title: { fontSize: 20, fontWeight: '600', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
});
