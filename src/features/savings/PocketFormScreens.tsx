/** Load a savings pocket and open it in a form. */
import { useEffect, useState, type ReactNode } from 'react';

import { useDb } from '@/data/useDb';
import type { MoveDirection } from '@/domain/savings';

import { MissingSheet } from '../shared/Missing';
import { MoveForm } from './MoveForm';
import { PocketForm } from './PocketForm';
import { loadMoveForm, type MoveFormData } from './savingsUseCases';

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
      {(data) => (
        <MoveForm pocket={data.pocket} direction={direction} data={data} onDone={onDone} />
      )}
    </WithPocket>
  );
}

function WithPocket({ id, children }: { id: number; children: (data: MoveFormData) => ReactNode }) {
  const db = useDb();
  const [data, setData] = useState<MoveFormData | null | 'loading'>('loading');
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
  if (!data) {
    return (
      <MissingSheet
        title="This pocket does not exist."
        detail="Your open and closed pockets are in the Pockets tab."
      />
    );
  }
  return children(data);
}
