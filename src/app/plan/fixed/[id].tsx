import { useLocalSearchParams } from 'expo-router';

import { EditFixedCostScreen } from '@/features/plan/EditFixedCostScreen';
import { closeSheet } from '@/features/ui/Sheet';

export default function EditFixedCost() {
  const { id } = useLocalSearchParams<'/plan/fixed/[id]'>();
  return <EditFixedCostScreen id={Number(id)} onDone={closeSheet} />;
}
