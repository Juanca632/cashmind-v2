import { useEffect, useState } from 'react';

import { useDb } from '@/data/useDb';

import { MissingSheet } from '../shared/Missing';
import { findPayment, type PaymentWithName } from './cycleUseCases';
import { PaymentForm } from './PaymentForm';

interface Props {
  id: number;
  onDone: () => void;
}

/** Loads an automatic payment and opens it in the form. */
export function EditPaymentScreen({ id, onDone }: Props) {
  const db = useDb();
  const [payment, setPayment] = useState<PaymentWithName | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    findPayment(db, id).then(
      (found) => active && setPayment(found),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, id]);

  if (error) throw error;
  if (payment === 'loading') return null;
  if (!payment) {
    return (
      <MissingSheet
        title="This payment no longer exists."
        detail="It is not in your movements, and it does not count in your balance."
      />
    );
  }
  return <PaymentForm payment={payment} onDone={onDone} />;
}
