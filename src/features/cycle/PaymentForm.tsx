import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { paymentExpense } from '@/domain/fixedPayments';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { CATEGORIES, type Category } from '@/domain/types';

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
import { formatDate, today, toLocalDate } from '../shared/today';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { useFormAction } from '../shared/useFormAction';
import { editPayment, previewPayment, removePayment, type PaymentWithName } from './cycleUseCases';

interface Props {
  payment: PaymentWithName;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** R17: corrects one automatic payment, for example when the real bill was different. */
export function PaymentForm({ payment, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [amount, setAmount] = useState(centsToInput(payment.amountCents));
  const [date, setDate] = useState(payment.date);
  const [category, setCategory] = useState<Category>(payment.category);
  const [note, setNote] = useState(payment.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const found = validateMovement(
      { ...paymentExpense(payment), amountCents, date },
      today(),
      firstDate,
    );
    setErrors(found);
    if (amountCents === null || Object.keys(found).length > 0) return false;

    const changes = { amountCents, date, category, note };
    const preview = await previewPayment(db, payment.id, changes);
    if (preview.previousCycle) {
      const accepted = await confirm({
        title: 'Change a previous cycle?',
        message: `${effectText(preview)} Continue?`,
        action: 'Continue',
      });
      if (!accepted) return false;
    }
    await editPayment(db, payment.id, changes);
    return true;
  }

  async function remove(): Promise<boolean> {
    const preview = await previewPayment(db, payment.id, null);
    const accepted = await confirm({
      title: 'Delete this payment?',
      message: `${effectText(preview)} The app will not record it again. This cannot be undone.`,
      action: 'Delete',
      destructive: true,
    });
    if (!accepted) return false;
    await removePayment(db, payment.id);
    return true;
  }

  return (
    <FormScreen>
      <View style={styles.summary}>
        <Text style={styles.name}>{payment.name}</Text>
        <Text style={styles.detail}>
          Recorded automatically: {formatEuros(payment.plannedCents)}, due on{' '}
          {formatDate(payment.dueDate)}. Changes here do not modify your plan.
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
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
      <DestructiveButton title="Delete" disabled={busy} onPress={() => run(remove)} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 4 },
  name: { fontSize: 20, fontWeight: '600', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
});
