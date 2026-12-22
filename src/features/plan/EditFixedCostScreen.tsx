import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDb } from '@/data/useDb';
import type { FixedExpense } from '@/domain/types';

import { colors } from '../colors';
import { FixedCostForm } from './FixedCostForm';
import { findFixedCost } from './planUseCases';

interface Props {
  id: number;
  onDone: () => void;
}

/** Loads a fixed cost and opens it in the form. */
export function EditFixedCostScreen({ id, onDone }: Props) {
  const db = useDb();
  const [fixedCost, setFixedCost] = useState<FixedExpense | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    findFixedCost(db, id).then(
      (found) => active && setFixedCost(found),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, id]);

  if (error) throw error;
  if (fixedCost === 'loading') return null;
  if (!fixedCost) return <Text style={styles.missing}>This fixed cost no longer exists.</Text>;
  return <FixedCostForm fixedCost={fixedCost} onDone={onDone} />;
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
