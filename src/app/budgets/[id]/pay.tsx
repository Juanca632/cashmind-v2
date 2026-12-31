import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback } from 'react';

import { PayBudgetScreen } from '@/features/budgets/BudgetFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function PayBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/pay'>();
  const navigation = useNavigation();

  /** The budget is closed now, so its own screen closes too: back to the tab that opened it. */
  const closeForm = useCallback(() => {
    const { routes = [], index = 0 } = navigation.getState() ?? {};
    if (routes[index - 1]?.name === 'budgets/[id]/index') router.dismiss(2);
    else closeSheet();
  }, [navigation]);

  return <PayBudgetScreen id={Number(id)} onDone={closeForm} />;
}
