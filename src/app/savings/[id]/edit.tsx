import { useLocalSearchParams } from 'expo-router';

import { RenamePocketScreen } from '@/features/savings/PocketFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function RenamePocket() {
  const { id } = useLocalSearchParams<'/savings/[id]/edit'>();
  return <RenamePocketScreen id={Number(id)} onDone={closeSheet} />;
}
