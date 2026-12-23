import { formatEuros } from '@/domain/money';

/** What the app must show before an edit or a deletion. */
export interface Preview {
  /** The old or the new date is in a previous cycle (R27). */
  previousCycle: boolean;
  /** How much the current balance changes (R27). */
  effectCents: number;
  /** How much the free balance changes, when a pocket is involved (R11, R26). */
  freeEffectCents?: number;
  /** A salary is being deleted, and its cycle with it (D2). */
  deletesCycle: boolean;
}

/** R27: "This change modifies your current balance by +35 €." */
export function effectText({ effectCents, freeEffectCents = effectCents }: Preview): string {
  const effects: string[] = [];
  if (effectCents !== 0) {
    effects.push(`your current balance by ${formatEuros(effectCents, { sign: true })}`);
  }
  // Without pockets both change the same, and saying it once is enough.
  if (freeEffectCents !== effectCents && freeEffectCents !== 0) {
    effects.push(`your free balance by ${formatEuros(freeEffectCents, { sign: true })}`);
  }
  return effects.length === 0
    ? 'This change does not modify your current balance.'
    : `This change modifies ${effects.join(' and ')}.`;
}
