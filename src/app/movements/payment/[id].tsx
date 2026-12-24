import { router, useLocalSearchParams } from 'expo-router';

import { EditPaymentScreen } from '@/features/cycle/EditPaymentScreen';

/** Back to the list that opened it; to the first screen when the form is the first one. */
const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function EditPayment() {
  const { id } = useLocalSearchParams<'/movements/payment/[id]'>();
  return <EditPaymentScreen id={Number(id)} onDone={closeForm} />;
}
