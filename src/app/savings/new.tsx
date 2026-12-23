import { router } from 'expo-router';

import { PocketForm } from '@/features/savings/PocketForm';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/savings');

export default function NewPocket() {
  return <PocketForm onDone={closeForm} />;
}
