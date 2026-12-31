/**
 * Euros as text: read what the user types and show amounts.
 * Everything else in the app works with integer cents (Constitution I).
 */

/**
 * Reads an amount typed by the user into cents, without floating point.
 * Comma and dot are both the decimal separator: '12,50' and '12.50' → 1250. There is no
 * thousands separator, so '1,970' has three decimals and is not valid. '12.' means 12 € and
 * '.5' means 0.50 €. Spaces around the amount are ignored.
 *
 * Returns `null` when the text is not an amount greater than 0 with at most two decimals,
 * or when its cents do not fit in a safe integer.
 */
export function parseEuros(text: string): number | null {
  const cents = parseEurosOrZero(text);
  return cents === 0 ? null : cents;
}

/**
 * Like `parseEuros`, but 0 is an amount: '0' → 0. For what can be empty of money, such as an
 * opening balance (R18). A text without digits is still not an amount.
 */
export function parseEurosOrZero(text: string): number | null {
  const match = /^(\d*)(?:[.,](\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, euros, decimals = ''] = match;
  if (euros === '' && decimals === '') return null;
  // '12,5' → '1250'.
  const cents = Number(euros + decimals.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Shows cents as in docs/business-rules.md: 197000 → '1,970 €', 1250 → '12.50 €', 0 → '0 €'.
 * The two decimals appear only when the amount is not a whole number of euros. Negative
 * amounts start with the minus sign U+2212: −1000 → '−10 €'. A normal space goes before €.
 *
 * With `sign: true`, positive amounts start with '+' (R27: 3500 → '+35 €'); 0 has no sign.
 */
export function formatEuros(cents: number, options: { sign?: boolean } = {}): string {
  const absolute = Math.abs(cents);
  const euros = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  const rest = absolute % 100;
  const decimals = rest === 0 ? '' : `.${String(rest).padStart(2, '0')}`;
  const prefix = cents < 0 ? '−' : options.sign && cents > 0 ? '+' : '';
  return `${prefix}${euros}${decimals} €`;
}

/** Cents as text that `parseEuros` reads back, to edit an amount: 1250 → '12.50', 3000 → '30'. */
export function centsToInput(cents: number): string {
  return formatEuros(cents).replace(' €', '').replaceAll(',', '');
}

/**
 * What to draw at `progress` (from 0 to 1) of a count, slower at its end. In whole euros, so that
 * the cents do not flicker; the last one is the exact amount.
 */
export function countFrame(fromCents: number, toCents: number, progress: number): number {
  if (progress >= 1) return toCents;
  const eased = 1 - (1 - progress) ** 3;
  return Math.round((fromCents + (toCents - fromCents) * eased) / 100) * 100;
}
