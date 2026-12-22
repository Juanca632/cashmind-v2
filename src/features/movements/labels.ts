import type { MovementKind } from '@/domain/types';

export const KIND_LABELS: Record<MovementKind, string> = {
  expense: 'Expense',
  salary: 'Salary',
  other_income: 'Other income',
  refund: 'Refund',
  transfer: 'Transfer',
  opening: 'Opening balance',
};
