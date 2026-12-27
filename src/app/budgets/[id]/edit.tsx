import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { EditBudgetScreen } from '@/features/budgets/BudgetFormScreens';

export default function EditBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/edit'>();
  /** Unlike `router.back()`, it also works when the form is the first screen. */
  const closeForm = useCallback(
    () => router.dismissTo({ pathname: '/budgets/[id]', params: { id } }),
    [id],
  );
  return <EditBudgetScreen id={Number(id)} onDone={closeForm} />;
}
