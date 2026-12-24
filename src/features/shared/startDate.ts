import { createContext, use } from 'react';

import { EARLIEST_DATE } from '@/domain/dates';
import type { IsoDate } from '@/domain/types';

import { formatDate } from './today';

/** R18: the day from which I record everything. `null` until the setup is done. */
export const StartDate = createContext<IsoDate | null>(null);

/** The first date that a form accepts. */
export const useFirstDate = (): IsoDate => use(StartDate) ?? EARLIEST_DATE;

/** What a form says about a wrong date. */
export function dateErrorText(
  error: 'future' | 'before_start' | undefined,
  startDate: IsoDate,
): string | undefined {
  if (error === 'future') return 'The date cannot be in the future.';
  if (error === 'before_start') return beforeStartText(startDate);
  return undefined;
}

export const beforeStartText = (startDate: IsoDate) =>
  `The first date is ${formatDate(startDate)}: what happened before is in your opening balances.`;
