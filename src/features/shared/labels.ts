import type { Category } from '@/domain/types';

import type { IconName } from '../ui/Icon';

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

export const CATEGORY_ICONS: Record<Category, IconName> = {
  housing: 'home',
  groceries: 'cart',
  transport: 'bus',
  eating_out: 'cup',
  leisure: 'music',
  health: 'heart',
  subscriptions: 'repeat',
  other: 'box',
};
