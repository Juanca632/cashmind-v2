import { useLocalSearchParams } from 'expo-router';

import { EditBudgetScreen } from '@/features/budgets/BudgetFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function EditBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/edit'>();
  return <EditBudgetScreen id={Number(id)} onDone={closeSheet} />;
}
