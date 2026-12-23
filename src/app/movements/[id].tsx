import { router, useLocalSearchParams } from 'expo-router';

import { EditMovementScreen } from '@/features/movements/EditMovementScreen';

/** Back to the list or the pocket that opened it; to the list when the form is the first screen. */
const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function EditMovement() {
  const { id } = useLocalSearchParams<'/movements/[id]'>();
  return <EditMovementScreen id={Number(id)} onDone={closeForm} />;
}
