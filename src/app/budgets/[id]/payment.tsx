import { useLocalSearchParams } from 'expo-router';

import { EditBudgetPaymentScreen } from '@/features/budgets/BudgetFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function EditBudgetPayment() {
  const { id } = useLocalSearchParams<'/budgets/[id]/payment'>();
  return <EditBudgetPaymentScreen id={Number(id)} onDone={closeSheet} />;
}
