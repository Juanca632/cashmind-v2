import { formatEuros } from '@/domain/money';
import type { ChangeProblem } from '@/domain/savings';
import type { MovementDraft } from '@/domain/types';

/**
 * Tells me why a change cannot be saved. When I take money from somewhere, how much there is;
 * when I correct a move whose money is already used, how much would be missing.
 */
export function problemText(
  problem: ChangeProblem,
  after: MovementDraft | null,
  names: ReadonlyMap<number, string>,
): string {
  const name = problem.pocketId === null ? null : (names.get(problem.pocketId) ?? 'This pocket');
  if (problem.type === 'closed') return `${name} is closed. Reopen it to change its money.`;

  const { pocketId, availableCents, missingCents } = problem;
  if (after && after.kind !== 'salary' && after.fromPocketId === pocketId) {
    // Without this movement: when I correct one, its own money can be used again.
    if (name) return `You can take up to ${formatEuros(availableCents)} from ${name}.`;
    return availableCents > 0
      ? `You can move up to ${formatEuros(availableCents)} from your free balance.`
      : 'You have no free money to move.';
  }
  return `${name ?? 'Your free balance'} would be ${formatEuros(missingCents)} short: that money is already used.`;
}
