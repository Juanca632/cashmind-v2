import { useState } from 'react';

import { useDb } from '@/data/useDb';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateFixedCost, type FixedCostErrors } from '@/domain/planRules';
import {
  CATEGORIES,
  FREQUENCIES,
  type Category,
  type FixedExpense,
  type Frequency,
  type IsoDate,
} from '@/domain/types';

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
import { beforeStartText, useFirstDate } from '../shared/startDate';
import { toLocalDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { FREQUENCY_LABELS } from './labels';
import { addFixedCost, cancelFixedCost, editFixedCost, previewDue } from './planUseCases';

interface Props {
  /** The fixed cost to edit; without it, the form adds a new one. */
  fixedCost?: FixedExpense;
  /** Called after saving or cancelling the fixed cost. */
  onDone: () => void;
}

export function FixedCostForm({ fixedCost, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [name, setName] = useState(fixedCost?.name ?? '');
  const [amount, setAmount] = useState(fixedCost ? centsToInput(fixedCost.amountCents) : '');
  const [frequency, setFrequency] = useState<Frequency>(fixedCost?.frequency ?? 'monthly');
  const [nextDate, setNextDate] = useState<IsoDate | null>(fixedCost?.nextDate ?? null);
  const [category, setCategory] = useState<Category | null>(fixedCost?.category ?? null);
  const [errors, setErrors] = useState<FixedCostErrors>({});

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const found = validateFixedCost({ name, amountCents, nextDate, category }, firstDate);
    setErrors(found);
    if (Object.keys(found).length > 0) return false;
    // Already checked above; this tells TypeScript.
    if (amountCents === null || nextDate === null || category === null) return false;

    const input = { name, amountCents, frequency, nextDate, category };
    const due = await previewDue(db, fixedCost?.id ?? null, input, fixedCost?.nextDate);
    if (due.count > 0) {
      const payments = due.count === 1 ? '1 payment' : `${due.count} payments`;
      const accepted = await confirm({
        title: 'Record past payments?',
        message: `The next payment is already due. This records ${payments}: ${formatEuros(due.totalCents)} in total.`,
        action: 'Save',
      });
      if (!accepted) return false;
    }
    if (fixedCost) await editFixedCost(db, fixedCost.id, input, fixedCost.nextDate);
    else await addFixedCost(db, input);
    return true;
  }

  async function cancel(id: number): Promise<boolean> {
    const accepted = await confirm({
      title: 'Cancel this fixed cost?',
      message: 'It leaves your plan and cannot be restored. You can add it again.',
      action: 'Cancel fixed cost',
      dismiss: 'Keep it',
      destructive: true,
    });
    if (!accepted) return false;
    await cancelFixedCost(db, id);
    return true;
  }

  return (
    <FormScreen>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Rent"
        autoFocus={!fixedCost}
        error={errors.name && 'Enter a name.'}
      />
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
        label="Frequency"
        options={FREQUENCIES}
        labels={FREQUENCY_LABELS}
        selected={frequency}
        onSelect={setFrequency}
      />
      <DateField
        label="Next payment"
        value={nextDate}
        onChange={setNextDate}
        minimumDate={toLocalDate(firstDate)}
        error={
          errors.nextDate === 'before_start'
            ? beforeStartText(firstDate)
            : errors.nextDate && 'Choose the date of the next payment.'
        }
      />
      <Options
        label="Category"
        options={CATEGORIES}
        labels={CATEGORY_LABELS}
        selected={category}
        onSelect={setCategory}
        error={errors.category && 'Choose a category.'}
      />
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
      {fixedCost ? (
        <DestructiveButton
          title="Cancel fixed cost"
          disabled={busy}
          onPress={() => run(() => cancel(fixedCost.id))}
        />
      ) : null}
    </FormScreen>
  );
}
