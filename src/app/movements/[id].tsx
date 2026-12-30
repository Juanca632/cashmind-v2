import { useLocalSearchParams } from 'expo-router';

import { EditMovementScreen } from '@/features/movements/EditMovementScreen';
import { closeSheet } from '@/features/ui/Sheet';

export default function EditMovement() {
  const { id } = useLocalSearchParams<'/movements/[id]'>();
  return <EditMovementScreen id={Number(id)} onDone={closeSheet} />;
}
