import { formatEuros } from '@/domain/money';

import type { IconName } from '../ui/Icon';
import { Row } from '../ui/Row';
import type { Tint } from '../ui/theme';

interface Props {
  title: string;
  amountCents: number;
  /** A line under the title. */
  detail?: string;
  /** The detail is something that I should not miss. */
  urgent?: boolean;
  icon?: IconName;
  tint?: Tint;
  onPress: () => void;
}

/** Something with an amount in a list, such as a pocket. It opens its screen. */
export function AmountRow({ amountCents, detail, ...row }: Props) {
  return <Row {...row} chevron details={[detail]} amount={formatEuros(amountCents)} />;
}
