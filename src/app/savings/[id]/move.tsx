import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { NewMoveScreen } from '@/features/savings/PocketFormScreens';

export default function NewMove() {
  const { id, direction } = useLocalSearchParams<'/savings/[id]/move', { direction?: string }>();
  /** Unlike `router.back()`, it also works when the form is the first screen. */
  const closeForm = useCallback(
    () => router.dismissTo({ pathname: '/savings/[id]', params: { id } }),
    [id],
  );
  return (
    <NewMoveScreen
      id={Number(id)}
      direction={direction === 'out' ? 'out' : 'in'}
      onDone={closeForm}
    />
  );
}
