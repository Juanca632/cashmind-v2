import { router, useLocalSearchParams } from 'expo-router';

import { PayBudgetScreen } from '@/features/budgets/BudgetFormScreens';

/** The budget is closed now, so its own screen closes too. */
const closeForm = () => router.dismissTo('/pockets');

export default function PayBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/pay'>();
  return <PayBudgetScreen id={Number(id)} onDone={closeForm} />;
}
