import { useLocalSearchParams } from 'expo-router';

import { MovementForm } from '@/features/movements/MovementForm';
import { closeSheet } from '@/features/ui/Sheet';

export default function NewMovement() {
  const { kind } = useLocalSearchParams<'/movements/new', { kind?: string }>();
  return <MovementForm startsAs={kind === 'salary' ? 'salary' : 'expense'} onDone={closeSheet} />;
}
