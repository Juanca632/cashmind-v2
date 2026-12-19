import { router } from 'expo-router';

import { MovementForm } from '@/features/movements/MovementForm';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/');

export default function NewMovement() {
  return <MovementForm onDone={closeForm} />;
}
