import { router, useLocalSearchParams } from 'expo-router';

import { EditFixedCostScreen } from '@/features/plan/EditFixedCostScreen';

/** Back to the plan or to the first screen, whichever opened it. */
const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/plan'));

export default function EditFixedCost() {
  const { id } = useLocalSearchParams<'/plan/fixed/[id]'>();
  return <EditFixedCostScreen id={Number(id)} onDone={closeForm} />;
}
