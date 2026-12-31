import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback } from 'react';

import { PayBudgetScreen } from '@/features/budgets/BudgetFormScreens';

export default function PayBudget() {
  const { id } = useLocalSearchParams<'/budgets/[id]/pay'>();
  const navigation = useNavigation();

  /**
   * The budget is closed now, so its own screen closes too: back to the pockets or to the first
   * screen, whichever opened it. Without one of them below, it opens the pockets.
   */
  const closeForm = useCallback(() => {
    const below = navigation.getState()?.index ?? 0;
    if (below >= 2) return router.dismiss(2);
    if (below === 1) router.back();
    router.replace('/pockets');
  }, [navigation]);

  return <PayBudgetScreen id={Number(id)} onDone={closeForm} />;
}
