import { View } from 'react-native';

import { formatEuros } from '@/domain/money';

import { AppText } from '../ui/AppText';
import { IconTile } from '../ui/Card';
import type { IconName } from '../ui/Icon';
import { RADIUS, type Tint } from '../ui/theme';
import { themed } from '../ui/ThemeProvider';

interface Props {
  title: string;
  amountCents: number;
  detail?: string;
  icon?: IconName;
  tint?: Tint;
}

/** An amount that stands out at the top of a screen or a section. */
export function SummaryCard({ title, amountCents, detail, icon, tint = 'savings' }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {icon ? <IconTile icon={icon} tint={tint} /> : null}
      <AppText variant="label" color="textMuted" style={styles.text}>
        {title}
      </AppText>
      {/* It shrinks instead of breaking in the middle of the amount. */}
      <AppText variant="figure" numberOfLines={1} adjustsFontSizeToFit>
        {formatEuros(amountCents)}
      </AppText>
      {detail ? (
        <AppText variant="label" color="textMuted" style={styles.text}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    alignItems: 'center',
    gap: 4,
    padding: 20,
    borderRadius: RADIUS.hero,
    backgroundColor: colors.card,
  },
  text: { textAlign: 'center' },
}));
