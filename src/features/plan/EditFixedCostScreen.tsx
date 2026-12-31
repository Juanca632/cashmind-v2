import { useEffect, useState } from 'react';

import { useDb } from '@/data/useDb';
import type { FixedExpense } from '@/domain/types';

import { MissingSheet } from '../shared/Missing';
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
  if (!fixedCost) {
    return (
      <MissingSheet
        title="This fixed cost no longer exists."
        detail="It is not in your plan now. You can add it again there."
      />
    );
  }
  return <FixedCostForm fixedCost={fixedCost} onDone={onDone} />;
}
