import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDb } from '@/data/useDb';

import { colors } from '../colors';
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
  if (!payment) return <Text style={styles.missing}>This payment no longer exists.</Text>;
  return <PaymentForm payment={payment} onDone={onDone} />;
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
