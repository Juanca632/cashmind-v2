import { useState } from 'react';
import { View } from 'react-native';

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
import { beforeStartText, useFirstDate } from '../shared/startDate';
import { toLocalDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { confirm } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Segmented } from '../ui/Segmented';
import { useMarkDirty } from '../ui/sheetGuard';
import { themed } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';
import { FREQUENCY_LABELS } from './labels';
import { addFixedCost, cancelFixedCost, editFixedCost, previewDue } from './planUseCases';

interface Props {
  /** The fixed cost to edit; without it, the form adds a new one. */
  fixedCost?: FixedExpense;
  /** Called after saving or deleting the fixed cost. */
  onDone: () => void;
}

export function FixedCostForm({ fixedCost, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();
  const markDirty = useMarkDirty();
  const styles = useStyles();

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
    const payments = due.count === 1 ? '1 payment' : `${due.count} payments`;
    if (due.count > 0) {
      const accepted = await confirm({
        title: 'Record past payments?',
        message: `The next payment is already due. This records ${payments}: ${formatEuros(due.totalCents)} in total.`,
        action: 'Save',
      });
      if (!accepted) return false;
    }
    if (fixedCost) await editFixedCost(db, fixedCost.id, input, fixedCost.nextDate);
    else await addFixedCost(db, input);
    haptics.saved();
    const done = `${name.trim()} ${fixedCost ? 'saved' : 'added to your plan'}`;
    showToast(
      due.count > 0
        ? `${done}, with ${payments}: ${formatEuros(due.totalCents)} in total.`
        : `${done}.`,
    );
    return true;
  }

  async function remove(cost: FixedExpense): Promise<boolean> {
    const accepted = await confirm({
      title: `Delete ${cost.name}?`,
      message:
        'It leaves your plan and cannot be restored, but you can add it again. What is set aside for it goes back to your free balance. The payments already recorded stay.',
      action: 'Delete fixed cost',
      dismiss: 'Keep it',
      destructive: true,
    });
    if (!accepted) return false;
    await cancelFixedCost(db, cost.id);
    haptics.deleted();
    showToast(`${cost.name} deleted from your plan.`);
    return true;
  }

  return (
    <FormScreen title={fixedCost?.name ?? 'New fixed cost'}>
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
        autoFocus={!fixedCost}
        error={errors.amount && 'Enter an amount above 0, with at most 2 decimals.'}
      />
      <TextField
        label="Name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setErrors(without(errors, 'name'));
        }}
        placeholder="Rent"
        error={errors.name && 'Enter a name.'}
      />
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
      <View style={styles.group}>
        <AppText variant="label">How often</AppText>
        <Segmented
          label="How often"
          options={FREQUENCIES}
          labels={FREQUENCY_LABELS}
          selected={frequency}
          onSelect={(chosen) => {
            markDirty();
            setFrequency(chosen);
          }}
        />
      </View>
      <View style={styles.group}>
        <DateField
          label="Next payment"
          value={nextDate}
          onChange={(chosen) => {
            setNextDate(chosen);
            setErrors(without(errors, 'nextDate'));
          }}
          minimumDate={toLocalDate(firstDate)}
          error={
            errors.nextDate === 'before_start'
              ? beforeStartText(firstDate)
              : errors.nextDate && 'Choose the date of the next payment.'
          }
        />
        <AppText variant="detail" color="textMuted">
          The app records it for you that day.
        </AppText>
      </View>
      {Object.keys(errors).length > 0 ? <NotSaved /> : null}
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
      {fixedCost ? (
        <DestructiveButton
          title="Delete fixed cost"
          disabled={busy}
          onPress={() => run(() => remove(fixedCost))}
        />
      ) : null}
    </FormScreen>
  );
}

const useStyles = themed(() => ({ group: { gap: 6 } }));
