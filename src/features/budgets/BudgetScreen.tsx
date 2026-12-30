import { router, Stack } from 'expo-router';
import { useCallback } from 'react';

import type { Db } from '@/data/db';
import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import { dueStatus } from '@/domain/upcoming';
import type { IsoDate } from '@/domain/types';

import { useLoaded } from '../cycle/useLoaded';
import { MissingScreen } from '../shared/Missing';
import { DestructiveButton, PrimaryButton } from '../shared/formControls';
import { SummaryCard } from '../shared/SummaryCard';
import { formatDate, today } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import { confirm } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Row } from '../ui/Row';
import { ScrollScreen } from '../ui/Screen';
import { showToast } from '../ui/Toast';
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
  if (!data.found) {
    return <MissingScreen title="This budget is not open." detail="It was paid or cancelled." />;
  }
  return <Budget data={data.found} onCancelled={onCancelled} />;
}

/** "For 10 Jan 2027, in 11 days" */
function dueText(dueDate: IsoDate | null): string {
  if (!dueDate) return 'No date';
  const { status, days } = dueStatus(dueDate, today());
  if (status === 'overdue') return `Overdue: it was for ${formatDate(dueDate)}`;
  const when = status === 'today' ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  return `For ${formatDate(dueDate)}, ${when}`;
}

function Budget({ data, onCancelled }: { data: BudgetData; onCancelled: () => void }) {
  const db = useDb();
  const { busy, run } = useFormAction(onCancelled);
  const { budget, amountCents } = data;
  const params = { id: String(budget.id) };

  async function cancel(): Promise<boolean> {
    const held = formatEuros(amountCents);
    const accepted = await confirm({
      title: `Cancel ${budget.name}?`,
      message: `${held} go back to your free balance.`,
      action: 'Cancel budget',
      dismiss: 'Keep it',
      destructive: true,
    });
    if (!accepted) return false;
    await cancelBudget(db, budget.id);
    haptics.deleted();
    showToast(`${budget.name} is cancelled. ${held} are back in your free balance.`);
    return true;
  }

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: budget.name }} />
      <SummaryCard
        icon="gift"
        tint="budget"
        title="Set aside"
        amountCents={amountCents}
        detail={dueText(budget.dueDate)}
      />
      <PrimaryButton
        title="Pay"
        disabled={busy}
        onPress={() => router.navigate({ pathname: '/budgets/[id]/pay', params })}
      />
      <AppText color="textMuted">
        This money is set aside until you pay the budget or cancel it, so it is already out of what
        you can spend. If you pay less, the rest goes back to your free balance.
      </AppText>
      <Card rows>
        <Row
          icon="edit"
          tint="budget"
          title="Edit name, amount or date"
          onPress={
            busy ? undefined : () => router.navigate({ pathname: '/budgets/[id]/edit', params })
          }
        />
      </Card>
      <DestructiveButton title="Cancel budget" disabled={busy} onPress={() => run(cancel)} />
    </ScrollScreen>
  );
}
