import { router, useLocalSearchParams } from 'expo-router';

import { PayBudgetScreen } from '@/features/budgets/BudgetFormScreens';

/**
 * The budget is closed now, so its own screen closes too: back to the pockets or to the first
 * screen, whichever opened it.
 */
const closeForm = () => (router.canGoBack() ? router.dismiss(2) : router.replace('/pockets'));

export default function PayBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/pay'>();
  return <PayBudgetScreen id={Number(id)} onDone={closeForm} />;
}
