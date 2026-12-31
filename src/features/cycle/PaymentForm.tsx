import { useState } from 'react';

import { useDb } from '@/data/useDb';
import { paymentExpense } from '@/domain/fixedPayments';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { CATEGORIES, type Category } from '@/domain/types';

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
import { formatDate, today, toLocalDate } from '../shared/today';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { useFormAction } from '../shared/useFormAction';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { confirm } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { showToast } from '../ui/Toast';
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
    haptics.saved();
    showToast(`${payment.name} payment saved: ${formatEuros(amountCents)}.`);
    return true;
  }

  async function remove(): Promise<boolean> {
    const preview = await previewPayment(db, payment.id, null);
    const accepted = await confirm({
      title: `Delete the ${payment.name} payment of ${formatDate(payment.date)}?`,
      message: `${effectText(preview)} The app will not record it again. This cannot be undone.`,
      action: 'Delete payment',
      destructive: true,
    });
    if (!accepted) return false;
    await removePayment(db, payment.id);
    haptics.deleted();
    showToast(`${payment.name} payment deleted.`);
    return true;
  }

  return (
    <FormScreen title={payment.name}>
      <AppText color="textMuted">
        Recorded automatically: {formatEuros(payment.plannedCents)}, due on{' '}
        {formatDate(payment.dueDate)}. Changes here do not modify your plan.
      </AppText>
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
      <Options
        label="Category"
        options={CATEGORIES}
        labels={CATEGORY_LABELS}
        icons={CATEGORY_ICONS}
        selected={category}
        onSelect={setCategory}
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
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
      <DestructiveButton title="Delete payment" disabled={busy} onPress={() => run(remove)} />
    </FormScreen>
  );
}
