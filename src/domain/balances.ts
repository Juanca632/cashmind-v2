/**
 * Balances: how much money is in the account, in the free balance and in each pocket.
 * Balances are never stored; they are computed from the movements (R1, R6, R9, D1, D3).
 * All amounts are integer cents.
 */
import type { IsoDate, Movement, MovementKind } from './types';

/** D3: these kinds bring money into the account from outside. */
const INCOMING: readonly MovementKind[] = ['salary', 'other_income', 'refund', 'opening'];

/** A place that holds money: a pocket id, or `null` for the free balance (D3). */
type Place = number | null;

/** D1: only movements dated on or after the start date count. Dates sort as text. */
function counted(movements: readonly Movement[], startDate: IsoDate): Movement[] {
  return movements.filter((m) => m.date >= startDate);
}

/** D3: how one movement changes the money in one place. */
function changeIn(place: Place, m: Movement): number {
  if (INCOMING.includes(m.kind)) return m.toPocketId === place ? m.amountCents : 0;
  if (m.kind === 'expense') return m.fromPocketId === place ? -m.amountCents : 0;
  // transfer: out of `from`, into `to`.
  let change = 0;
  if (m.fromPocketId === place) change -= m.amountCents;
  if (m.toPocketId === place) change += m.amountCents;
  return change;
}

function placeBalance(movements: readonly Movement[], place: Place, startDate: IsoDate): number {
  return counted(movements, startDate).reduce((sum, m) => sum + changeIn(place, m), 0);
}

/**
 * R1, D1, D3: all the money in the account, like a bank balance.
 * Only movements dated on or after `startDate` count.
 */
export function totalBalance(movements: readonly Movement[], startDate: IsoDate): number {
  return counted(movements, startDate).reduce((sum, m) => {
    if (INCOMING.includes(m.kind)) return sum + m.amountCents;
    if (m.kind === 'expense') return sum - m.amountCents;
    return sum; // a transfer stays inside the account
  }, 0);
}

/**
 * R6, D1, D3: the total balance minus everything in pockets.
 * It is never reset between cycles, so a negative one carries over (R8).
 *
 * Computed on its own from the movements, not as total − pockets, so the golden rule (R9)
 * is a real check of the code and not true by construction.
 */
export function freeBalance(movements: readonly Movement[], startDate: IsoDate): number {
  return placeBalance(movements, null, startDate);
}

/**
 * D1, D3: the money in one pocket. 0 for a pocket that no counted movement touches.
 * The raw sum, never clamped, or money would vanish (R1, R9). An overpayment is split when it
 * is recorded (D3), so a negative pocket means inconsistent data, not a normal payment.
 */
export function pocketBalance(
  movements: readonly Movement[],
  pocketId: number,
  startDate: IsoDate,
): number {
  return placeBalance(movements, pocketId, startDate);
}

/** R6: what I can spend if I follow this cycle's plan. Pending savings come from R11. */
export function canSpend(freeBalanceCents: number, pendingSavingsCents: number): number {
  return freeBalanceCents - pendingSavingsCents;
}
