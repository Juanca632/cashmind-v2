import { useLocalSearchParams } from 'expo-router';

import { PocketScreen } from '@/features/savings/PocketScreen';

export default function Pocket() {
  const { id } = useLocalSearchParams<'/savings/[id]'>();
  return <PocketScreen id={Number(id)} />;
}
