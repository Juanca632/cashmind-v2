import { useLocalSearchParams } from 'expo-router';

import { EditPaymentScreen } from '@/features/cycle/EditPaymentScreen';
import { closeSheet } from '@/features/ui/Sheet';

export default function EditPayment() {
  const { id } = useLocalSearchParams<'/movements/payment/[id]'>();
  return <EditPaymentScreen id={Number(id)} onDone={closeSheet} />;
}
