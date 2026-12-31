import { useLocalSearchParams } from 'expo-router';

import { BudgetScreen } from '@/features/budgets/BudgetScreen';
import { closeSheet } from '@/features/ui/Sheet';

export default function Budget() {
  const { id } = useLocalSearchParams<'/budgets/[id]'>();
  return <BudgetScreen id={Number(id)} onCancelled={closeSheet} />;
}
