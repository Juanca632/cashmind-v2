import { useState } from 'react';

import { useDb } from '@/data/useDb';
import { maxBudgetCents } from '@/domain/budgets';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import type { IsoDate } from '@/domain/types';

import { DateField, FormScreen, PrimaryButton, TextField } from '../shared/formControls';
import { today, toLocalDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { haptics } from '../ui/haptics';
import { showToast } from '../ui/Toast';
import { changeBudget, createBudget, type BudgetData, type BudgetProblem } from './budgetUseCases';

interface Props {
  /** The budget to edit; without it, the form creates a new one. */
  data?: BudgetData;
  freeCents: number;
  /** Called after saving. */
  onDone: () => void;
}

function amountError({ amount, maxCents }: BudgetProblem): string | undefined {
  if (amount === 'invalid') return 'Enter an amount above 0, with at most 2 decimals.';
  return amount && `You can set aside up to ${formatEuros(maxCents)}.`;
}

/** R16: the name, the amount and the date of a budget. */
export function BudgetForm({ data, freeCents, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const [name, setName] = useState(data?.budget.name ?? '');
  const [amount, setAmount] = useState(data ? centsToInput(data.amountCents) : '');
  const [dueDate, setDueDate] = useState<IsoDate | null>(data?.budget.dueDate ?? null);
  const [problem, setProblem] = useState<BudgetProblem | null>(null);

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const fields = { name, amountCents, dueDate };
    const found = data
      ? await changeBudget(db, data.budget.id, fields)
      : await createBudget(db, fields);
    setProblem(found);
    if (found || amountCents === null) return false;
    haptics.saved();
    const saved = name.trim();
    showToast(data ? `${saved} saved.` : `${formatEuros(amountCents)} set aside for ${saved}.`);
    return true;
  }

  return (
    <FormScreen title={data ? `Edit ${data.budget.name}` : 'New budget'}>
      <TextField
        label="Name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setProblem(problem && without(problem, 'name'));
        }}
        placeholder="Birthday gift, Car repair…"
        autoFocus={!data}
        error={problem?.name && 'Enter a name.'}
      />
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={(text) => {
          setAmount(text);
          setProblem(problem && without(problem, 'amount'));
        }}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={problem ? amountError(problem) : undefined}
      />
      {problem?.amount === 'too_high' ? null : (
        <AppText variant="label" color="textMuted" style={CENTRED}>
          {data
            ? `You can set aside up to ${formatEuros(maxBudgetCents(freeCents, data.amountCents))}.`
            : `Free balance: ${formatEuros(freeCents)}`}
        </AppText>
      )}
      <DateField
        label="Date (optional)"
        value={dueDate}
        onChange={(chosen) => {
          setDueDate(chosen);
          setProblem(problem && without(problem, 'dueDate'));
        }}
        onClear={() => {
          setDueDate(null);
          setProblem(problem && without(problem, 'dueDate'));
        }}
        minimumDate={toLocalDate(today())}
        error={problem?.dueDate && 'Choose today or a later date.'}
      />
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
    </FormScreen>
  );
}

const CENTRED = { textAlign: 'center' } as const;
