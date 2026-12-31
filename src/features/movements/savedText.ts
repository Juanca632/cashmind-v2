import type { Db } from '@/data/db';
import { formatEuros } from '@/domain/money';
import type { MovementKind } from '@/domain/types';

import { loadHome } from '../home/homeUseCases';
import { KIND_LABELS } from './labels';

/** What the app says after a save. The movement is already saved, so this never fails. */
export async function savedText(db: Db, kind: MovementKind): Promise<string> {
  const saved = `${KIND_LABELS[kind]} saved.`;
  try {
    const { canSpendCents } = await loadHome(db);
    return `${saved} You can spend ${formatEuros(canSpendCents)}.`;
  } catch {
    return saved;
  }
}
