import { router } from 'expo-router';

import type { BudgetsSummary } from '@/domain/budgets';

import { AmountRow } from '../shared/AmountRow';
import { SecondaryButton } from '../shared/formControls';
import { formatDate } from '../shared/today';
import { Card, Empty, SectionTitle } from '../ui/Card';

const newBudget = () => router.navigate('/budgets/new');

/** R16: the open budgets. */
export function BudgetsSection({ data }: { data: BudgetsSummary }) {
  if (data.open.length === 0) {
    return (
      <>
        <SectionTitle title="Budgets" />
        <Empty
          icon="gift"
          title="No budgets"
          detail="A budget sets money aside for one payment, for example a gift. Create one to keep it out of what you can spend."
        >
          <SecondaryButton title="New budget" onPress={newBudget} />
        </Empty>
      </>
    );
  }
  return (
    <>
      <SectionTitle title="Budgets" action={{ title: 'New budget', onPress: newBudget }} />
      <Card rows>
        {data.open.map(({ pocket, balanceCents }) => (
          <AmountRow
            key={pocket.id}
            icon="gift"
            tint="budget"
            title={pocket.name}
            amountCents={balanceCents}
            detail={pocket.dueDate ? `For ${formatDate(pocket.dueDate)}` : 'No date'}
            onPress={() =>
              router.navigate({ pathname: '/budgets/[id]', params: { id: String(pocket.id) } })
            }
          />
        ))}
      </Card>
    </>
  );
}
