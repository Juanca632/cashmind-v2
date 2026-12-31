/**
 * Shared vocabulary of the app: the entities and their allowed values.
 * Types only, no logic. `data/` stores these; `domain/` computes with them.
 * Amounts are always integer cents (Constitution I).
 */

/** Dates are `YYYY-MM-DD`; timestamps are ISO 8601 strings. Both sort as text. */
export type IsoDate = string;
export type IsoDateTime = string;

/** R12, R18: `transfer` moves money between free balance and pockets; `opening` is a starting balance. */
export const MOVEMENT_KINDS = [
  'expense',
  'salary',
  'other_income',
  'refund',
  'transfer',
  'opening',
] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** R10 */
export const POCKET_TYPES = ['fixed', 'savings', 'budget'] as const;
export type PocketType = (typeof POCKET_TYPES)[number];

/** R22: fixed list, for expenses (and refunds) only. */
export const CATEGORIES = [
  'housing',
  'groceries',
  'transport',
  'eating_out',
  'leisure',
  'health',
  'subscriptions',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** R17 */
export const FREQUENCIES = ['monthly', 'every_4_weeks'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** Money goes from one place to another. `null` = free balance. */
export interface Movement {
  id: number;
  date: IsoDate;
  kind: MovementKind;
  /** Always positive: the direction is given by `fromPocketId` / `toPocketId`. */
  amountCents: number;
  fromPocketId: number | null;
  toPocketId: number | null;
  /** Required for `expense` and `refund`, `null` otherwise (R22). */
  category: Category | null;
  note: string | null;
  /** Set on the payments of a fixed expense and on the money set aside for it. */
  fixedExpenseId: number | null;
  /** The payment this movement is part of: up to two expenses and a transfer (R17, D3). */
  fixedPaymentId: number | null;
  /** The budget this movement pays: up to two expenses and a transfer (R16, D3). */
  budgetId: number | null;
  /** Set when a cycle created this movement (D2). */
  cycleId: number | null;
}

/** Balances are never stored: they are computed from movements. */
export interface Pocket {
  id: number;
  name: string;
  type: PocketType;
  /** `null` = open. */
  closedAt: IsoDateTime | null;
  /** R16: the day I expect to pay a budget. `null` without one, and in the other types. */
  dueDate: IsoDate | null;
  createdAt: IsoDateTime;
}

export interface FixedExpense {
  id: number;
  name: string;
  amountCents: number;
  frequency: Frequency;
  nextDate: IsoDate;
  /** Day of the month, 1–31. Kept apart from `nextDate`, which is earlier in short months. */
  paymentDay: number;
  category: Category;
  /** `false` = cancelled, kept for history. */
  active: boolean;
}

/** One payment of a fixed expense, as the user sees it. Its movements are derived from it. */
export interface FixedPayment {
  id: number;
  fixedExpenseId: number;
  /** When it was due. Never changes, and is never paid twice. */
  dueDate: IsoDate;
  /** The real date: the due date until it is edited. */
  date: IsoDate;
  /** The amount in the plan when it was due. */
  plannedCents: number;
  /** The real amount. 0 = deleted. */
  amountCents: number;
  category: Category;
  note: string | null;
}

/** A snapshot taken the day the salary arrives, so plan changes never rewrite the past (R19). */
export interface Cycle {
  id: number;
  salaryMovementId: number;
  startDate: IsoDate;
  /** Integer 0–100. */
  savingsPercent: number;
  goalCents: number;
  fixedReservedCents: number;
  /** "Done for this cycle" (R11). */
  savingsDone: boolean;
}

export interface PlanVersion {
  id: number;
  /** Integer 0–100. */
  savingsPercent: number;
  createdAt: IsoDateTime;
}

/** `auto` follows the phone. */
export const THEME_CHOICES = ['auto', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export interface Settings {
  /** R18. `null` until the first run is completed. */
  startDate: IsoDate | null;
  /** R25 */
  appLock: boolean;
  theme: ThemeChoice;
}

/**
 * R2: a cycle runs from the day its salary arrives up to the day before the next salary.
 * `nextStart` is the next salary's date (exclusive), or `null` while the cycle is still open.
 */
export interface CycleRange {
  start: IsoDate;
  nextStart: IsoDate | null;
}

/** A movement that domain/ asks data/ to record. data/ gives it an id and, if needed, a cycle. */
export type MovementDraft = Omit<Movement, 'id' | 'cycleId'>;
