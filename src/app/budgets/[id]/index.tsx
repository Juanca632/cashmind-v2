import { router, useLocalSearchParams } from 'expo-router';

import { BudgetScreen } from '@/features/budgets/BudgetScreen';

const closeBudget = () => router.dismissTo('/pockets');

export default function Budget() {
  const { id } = useLocalSearchParams<'/budgets/[id]'>();
  return <BudgetScreen id={Number(id)} onCancelled={closeBudget} />;
}
