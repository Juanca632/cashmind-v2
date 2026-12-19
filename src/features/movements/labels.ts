import type { Category, MovementKind } from '@/domain/types';

export const KIND_LABELS: Record<MovementKind, string> = {
  expense: 'Expense',
  salary: 'Salary',
  other_income: 'Other income',
  refund: 'Refund',
  transfer: 'Transfer',
  opening: 'Opening balance',
};

/** R22 */
export const CATEGORY_LABELS: Record<Category, string> = {
  housing: 'Housing',
  groceries: 'Groceries',
  transport: 'Transport',
  eating_out: 'Eating out',
  leisure: 'Leisure',
  health: 'Health',
  subscriptions: 'Subscriptions',
  other: 'Other',
};
