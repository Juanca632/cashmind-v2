import { useLocalSearchParams } from 'expo-router';

import { MovementsScreen } from '@/features/movements/MovementsScreen';

/** `/movements?view=categories` opens the spending by category. */
export default function AllMovements() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return <MovementsScreen view={view === 'categories' ? 'categories' : 'list'} />;
}
