import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { RenamePocketScreen } from '@/features/savings/PocketFormScreens';

export default function RenamePocket() {
  const { id } = useLocalSearchParams<'/savings/[id]/edit'>();
  /** Unlike `router.back()`, it also works when the form is the first screen. */
  const closeForm = useCallback(
    () => router.dismissTo({ pathname: '/savings/[id]', params: { id } }),
    [id],
  );
  return <RenamePocketScreen id={Number(id)} onDone={closeForm} />;
}
