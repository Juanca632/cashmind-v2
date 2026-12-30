import { useLocalSearchParams } from 'expo-router';

import { NewMoveScreen } from '@/features/savings/PocketFormScreens';
import { closeSheet } from '@/features/ui/Sheet';

export default function NewMove() {
  const { id, direction } = useLocalSearchParams<'/savings/[id]/move', { direction?: string }>();
  return (
    <NewMoveScreen
      id={Number(id)}
      direction={direction === 'out' ? 'out' : 'in'}
      onDone={closeSheet}
    />
  );
}
