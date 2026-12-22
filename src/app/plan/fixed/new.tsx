import { router } from 'expo-router';

import { FixedCostForm } from '@/features/plan/FixedCostForm';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/plan');

export default function NewFixedCost() {
  return <FixedCostForm onDone={closeForm} />;
}
