import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { getMovement } from '@/data/movements';
import { useDb } from '@/data/useDb';
import type { Movement } from '@/domain/types';

import { colors } from '../colors';
import { MovementForm } from './MovementForm';

interface Props {
  id: number;
  onDone: () => void;
}

/** Loads a movement and opens it in the form. */
export function EditMovementScreen({ id, onDone }: Props) {
  const db = useDb();
  const [movement, setMovement] = useState<Movement | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    getMovement(db, id).then(
      (found) => active && setMovement(found),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, id]);

  if (error) throw error;
  if (movement === 'loading') return null;
  if (!movement) return <Text style={styles.missing}>This movement no longer exists.</Text>;
  return <MovementForm movement={movement} onDone={onDone} />;
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
