import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { formatEuros } from '@/domain/money';

import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import { SPACE } from '../ui/theme';
import { themed } from '../ui/ThemeProvider';

interface TileProps {
  title: string;
  amountCents: number;
  detail?: string;
  /** The title and the amount, as screen readers say them. */
  label?: string;
  /** Its action. */
  children?: ReactNode;
}

/** One of the amounts that go side by side at the top of a screen, inside `Tiles`. */
export function Tile({ title, amountCents, detail, label, children }: TileProps) {
  const styles = useStyles();
  const amount = formatEuros(amountCents);
  // With large text, one goes below the other.
  const large = useWindowDimensions().fontScale > 1.3;
  return (
    <Card style={[styles.tile, large && styles.wide]}>
      <View
        accessible
        accessibilityLabel={label ?? `${title} ${amount}`}
        accessibilityValue={detail ? { text: detail } : undefined}
      >
        <AppText variant="label" color="textMuted">
          {title}
        </AppText>
        <AppText variant="heading" numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
          {amount}
        </AppText>
        {detail ? (
          <AppText variant="detail" color="textMuted">
            {detail}
          </AppText>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.tiles}>{children}</View>;
}

const useStyles = themed(() => ({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.block },
  tile: { flexGrow: 1, flexShrink: 1, flexBasis: '40%', gap: 2, paddingVertical: 14 },
  wide: { flexBasis: '100%' },
  amount: { fontVariant: ['tabular-nums'] },
}));
