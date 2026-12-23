/** Load a savings pocket and open it in a form. */
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDb } from '@/data/useDb';
import type { MoveDirection } from '@/domain/savings';

import { colors } from '../colors';
import { MoveForm } from './MoveForm';
import { PocketForm } from './PocketForm';
import { loadMoveForm } from './savingsUseCases';

type FormData = NonNullable<Awaited<ReturnType<typeof loadMoveForm>>>;

interface Props {
  id: number;
  onDone: () => void;
}

export function RenamePocketScreen({ id, onDone }: Props) {
  return (
    <WithPocket id={id}>
      {({ pocket }) => <PocketForm pocket={pocket} onDone={onDone} />}
    </WithPocket>
  );
}

export function NewMoveScreen({ id, direction, onDone }: Props & { direction: MoveDirection }) {
  return (
    <WithPocket id={id}>
      {({ pocket, balanceCents, freeCents }) => (
        <MoveForm
          pocket={pocket}
          direction={direction}
          availableCents={direction === 'in' ? freeCents : balanceCents}
          onDone={onDone}
        />
      )}
    </WithPocket>
  );
}

function WithPocket({ id, children }: { id: number; children: (data: FormData) => ReactNode }) {
  const db = useDb();
  const [data, setData] = useState<FormData | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    loadMoveForm(db, id).then(
      (found) => active && setData(found),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, id]);

  if (error) throw error;
  if (data === 'loading') return null;
  if (!data) return <Text style={styles.missing}>This pocket does not exist.</Text>;
  return children(data);
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
});
