import { useEffect, useState } from 'react';

import type { Db } from '@/data/db';
import { getMovement } from '@/data/movements';
import { getPocket } from '@/data/pockets';
import { useDb } from '@/data/useDb';
import type { Movement, Pocket } from '@/domain/types';

import { MoveForm } from '../savings/MoveForm';
import { MissingSheet } from '../shared/Missing';
import { OpeningScreen } from '../start/OpeningScreen';
import { MovementForm } from './MovementForm';

interface Props {
  id: number;
  onDone: () => void;
}

interface Loaded {
  movement: Movement;
  /** The savings pocket of a move (R11). */
  movePocket: Pocket | null;
}

async function load(db: Db, id: number): Promise<Loaded | null> {
  const movement = await getMovement(db, id);
  if (!movement) return null;
  const pocketId = movement.kind === 'transfer' && (movement.fromPocketId ?? movement.toPocketId);
  return { movement, movePocket: pocketId ? await getPocket(db, pocketId) : null };
}

/** Loads a movement and opens it in its form. */
export function EditMovementScreen({ id, onDone }: Props) {
  const db = useDb();
  const [loaded, setLoaded] = useState<Loaded | null | 'loading'>('loading');
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    load(db, id).then(
      (found) => active && setLoaded(found),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db, id]);

  if (error) throw error;
  if (loaded === 'loading') return null;
  if (!loaded) {
    return (
      <MissingSheet
        title="This movement no longer exists."
        detail="It was deleted, so there is nothing to change."
      />
    );
  }
  const { movement, movePocket } = loaded;
  // R18: the opening balances are corrected together.
  if (movement.kind === 'opening') return <OpeningScreen onDone={onDone} />;
  if (movePocket) {
    const direction = movement.toPocketId === null ? 'out' : 'in';
    return (
      <MoveForm movement={movement} pocket={movePocket} direction={direction} onDone={onDone} />
    );
  }
  return <MovementForm movement={movement} onDone={onDone} />;
}
