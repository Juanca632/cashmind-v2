import { formatEuros } from '@/domain/money';

/** What the app must show before an edit or a deletion. */
export interface Preview {
  /** The old or the new date is in a previous cycle (R27). */
  previousCycle: boolean;
  /** How much the current balance changes (R27). */
  effectCents: number;
  /** A salary is being deleted, and its cycle with it (D2). */
  deletesCycle: boolean;
}

/** R27: "This change modifies your current balance by +35 €." */
export function effectText({ effectCents }: Preview): string {
  return effectCents === 0
    ? 'This change does not modify your current balance.'
    : `This change modifies your current balance by ${formatEuros(effectCents, { sign: true })}.`;
}
