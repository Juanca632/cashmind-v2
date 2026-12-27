import { router, useLocalSearchParams } from 'expo-router';

import { EditBudgetPaymentScreen } from '@/features/budgets/BudgetFormScreens';

/** Back to the list that opened it; to the first screen when the form is the first one. */
const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function EditBudgetPayment() {
  const { id } = useLocalSearchParams<'/budgets/[id]/payment'>();
  return <EditBudgetPaymentScreen id={Number(id)} onDone={closeForm} />;
}
