import { router } from 'expo-router';

import { NewBudgetScreen } from '@/features/budgets/BudgetFormScreens';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/pockets');

export default function NewBudget() {
  return <NewBudgetScreen onDone={closeForm} />;
}
