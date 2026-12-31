import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text } from 'react-native';

import type { Db } from '@/data/db';
import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { confirm } from '../shared/confirm';
import {
  DestructiveButton,
  FormScreen,
  PrimaryButton,
  SecondaryButton,
} from '../shared/formControls';
import { SummaryCard } from '../shared/SummaryCard';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { cancelBudget, loadBudget, type BudgetData } from './budgetUseCases';

interface Props {
  id: number;
  onCancelled: () => void;
}

/** One open budget and what I can do with it (R16). */
export function BudgetScreen({ id, onCancelled }: Props) {
  const load = useCallback(async (db: Db) => ({ found: await loadBudget(db, id) }), [id]);
  const { data } = useLoaded(load);

  if (!data) return null;
  if (!data.found) return <Text style={styles.missing}>This budget is not open.</Text>;
  return <Budget data={data.found} onCancelled={onCancelled} />;
}

function Budget({ data, onCancelled }: { data: BudgetData; onCancelled: () => void }) {
  const db = useDb();
  const { busy, run } = useFormAction(onCancelled);
  const { budget, amountCents } = data;
  const params = { id: String(budget.id) };

  async function cancel(): Promise<boolean> {
    const accepted = await confirm({
      title: `Cancel ${budget.name}?`,
      message: `${formatEuros(amountCents)} go back to your free balance.`,
      action: 'Cancel budget',
      dismiss: 'Keep it',
      destructive: true,
    });
    if (!accepted) return false;
    await cancelBudget(db, budget.id);
    return true;
  }

  return (
    <FormScreen>
      <SummaryCard
        title={budget.name}
        amountCents={amountCents}
        detail={
          budget.dueDate
            ? `For ${formatDate(budget.dueDate)}. Set aside until you pay it or cancel it`
            : 'Set aside until you pay it or cancel it'
        }
      />
      <PrimaryButton
        title="Pay"
        disabled={busy}
        onPress={() => router.navigate({ pathname: '/budgets/[id]/pay', params })}
      />
      <SecondaryButton
        title="Edit"
        disabled={busy}
        onPress={() => router.navigate({ pathname: '/budgets/[id]/edit', params })}
      />
      <DestructiveButton title="Cancel budget" disabled={busy} onPress={() => run(cancel)} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
