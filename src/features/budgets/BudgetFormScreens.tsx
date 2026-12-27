/** Load what a budget form needs and open it. */
import { useCallback } from 'react';
import { StyleSheet, Text } from 'react-native';

import type { Db } from '@/data/db';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { BudgetForm } from './BudgetForm';
import { BudgetPaymentForm } from './BudgetPaymentForm';
import { loadBudget, loadBudgetPayment, loadFreeBalance } from './budgetUseCases';

interface Props {
  id: number;
  onDone: () => void;
}

export function NewBudgetScreen({ onDone }: Pick<Props, 'onDone'>) {
  const { data } = useLoaded(loadFreeBalance);
  return data && <BudgetForm freeCents={data.freeCents} onDone={onDone} />;
}

function useBudget(id: number) {
  const load = useCallback(
    async (db: Db) => ({ found: await loadBudget(db, id), ...(await loadFreeBalance(db)) }),
    [id],
  );
  return useLoaded(load).data;
}

export function EditBudgetScreen({ id, onDone }: Props) {
  const data = useBudget(id);
  if (!data) return null;
  if (!data.found) return <Missing text="This budget is not open." />;
  return <BudgetForm data={data.found} freeCents={data.freeCents} onDone={onDone} />;
}

export function PayBudgetScreen({ id, onDone }: Props) {
  const data = useBudget(id);
  if (!data) return null;
  if (!data.found) return <Missing text="This budget is not open." />;
  const { budget, amountCents } = data.found;
  return <BudgetPaymentForm budget={budget} setAsideCents={amountCents} onDone={onDone} />;
}

export function EditBudgetPaymentScreen({ id, onDone }: Props) {
  const load = useCallback(async (db: Db) => ({ found: await loadBudgetPayment(db, id) }), [id]);
  const { data } = useLoaded(load);
  if (!data) return null;
  if (!data.found) return <Missing text="This payment no longer exists." />;
  return <BudgetPaymentForm {...data.found} onDone={onDone} />;
}

function Missing({ text }: { text: string }) {
  return <Text style={styles.missing}>{text}</Text>;
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
