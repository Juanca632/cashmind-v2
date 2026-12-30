import { NewBudgetScreen } from '@/features/budgets/BudgetFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function NewBudget() {
  return <NewBudgetScreen onDone={closeSheet} />;
}
