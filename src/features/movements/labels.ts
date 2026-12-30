import { addDays } from '@/domain/dates';
import type { IsoDate, MovementKind } from '@/domain/types';

import { formatDate, formatDay } from '../shared/today';
import type { IconName } from '../ui/Icon';

export const KIND_LABELS: Record<MovementKind, string> = {
  expense: 'Expense',
  salary: 'Salary',
  other_income: 'Other income',
  refund: 'Refund',
  transfer: 'Transfer',
  opening: 'Opening balance',
};

/** For what has no category. */
export const KIND_ICONS: Record<MovementKind, IconName> = {
  expense: 'cart',
  salary: 'arrowDown',
  other_income: 'gift',
  refund: 'arrowDown',
  transfer: 'swap',
  opening: 'wallet',
};

/** The title of a day in the list. The year only shows when it is not this one. */
export function dayTitle(date: IsoDate, today: IsoDate): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return date.slice(0, 4) === today.slice(0, 4) ? formatDay(date) : formatDate(date);
}
