import { router, useLocalSearchParams } from 'expo-router';

import { EditPaymentScreen } from '@/features/cycle/EditPaymentScreen';

/** Unlike `router.back()`, it also works when the form is the first screen. */
const closeForm = () => router.dismissTo('/');

export default function EditPayment() {
  const { id } = useLocalSearchParams<'/movements/payment/[id]'>();
  return <EditPaymentScreen id={Number(id)} onDone={closeForm} />;
}
