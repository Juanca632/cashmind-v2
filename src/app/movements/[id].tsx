import { router, useLocalSearchParams } from 'expo-router';

import { EditMovementScreen } from '@/features/movements/EditMovementScreen';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/');

export default function EditMovement() {
  const { id } = useLocalSearchParams<'/movements/[id]'>();
  return <EditMovementScreen id={Number(id)} onDone={closeForm} />;
}
