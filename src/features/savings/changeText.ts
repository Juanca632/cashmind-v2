import { formatEuros } from '@/domain/money';

/** "+200 € this cycle"; nothing when the pocket has not changed. */
export const changeText = (changeCents = 0): string | undefined =>
  changeCents === 0 ? undefined : `${formatEuros(changeCents, { sign: true })} this cycle`;
