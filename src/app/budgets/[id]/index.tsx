import { router, useLocalSearchParams } from 'expo-router';

import { BudgetScreen } from '@/features/budgets/BudgetScreen';

/** Back to the pockets or to the first screen, whichever opened it. */
const closeBudget = () => (router.canGoBack() ? router.back() : router.replace('/pockets'));

export default function Budget() {
  const { id } = useLocalSearchParams<'/budgets/[id]'>();
  return <BudgetScreen id={Number(id)} onCancelled={closeBudget} />;
}
