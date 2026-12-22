import { router, useLocalSearchParams } from 'expo-router';

import { EditFixedCostScreen } from '@/features/plan/EditFixedCostScreen';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/plan');

export default function EditFixedCost() {
  const { id } = useLocalSearchParams<'/plan/fixed/[id]'>();
  return <EditFixedCostScreen id={Number(id)} onDone={closeForm} />;
}
