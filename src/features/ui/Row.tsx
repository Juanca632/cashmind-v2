import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { IconTile } from './Card';
import { Icon, type IconName } from './Icon';
import { FONT, type Colors, type Tint } from './theme';
import { themed, useColors } from './ThemeProvider';

interface RowProps {
  icon?: IconName;
  tint?: Tint;
  title: string;
  /** Lines under the title. Empty ones are left out. */
  details?: (string | null | undefined | false)[];
  /** The first line is something that I should not miss. */
  urgent?: boolean;
  /** Already as text: every amount comes from `formatEuros`. */
  amount?: string;
  amountColor?: keyof Colors;
  /** Without it, the row is only information. */
  onPress?: () => void;
  /** The row opens a screen of its own, and not a sheet. */
  chevron?: boolean;
}

/** A row of a list, inside a `Card rows`. */
export function Row(props: RowProps) {
  const { icon, tint = 'expense', title, details = [], urgent, amount, amountColor } = props;
  const { onPress, chevron } = props;
  const styles = useStyles();
  const colors = useColors();
  const content = (
    <>
      {icon ? <IconTile icon={icon} tint={tint} /> : null}
      <View style={styles.main}>
        <View style={styles.text}>
          <AppText variant="strong">{title}</AppText>
          {details.filter(Boolean).map((detail, i) => (
            <AppText
              key={i}
              variant="detail"
              color={urgent && i === 0 ? 'danger' : 'textMuted'}
              style={urgent && i === 0 && styles.urgent}
              numberOfLines={2}
            >
              {detail}
            </AppText>
          ))}
        </View>
        {amount !== undefined ? (
          // It shrinks instead of breaking in the middle of a number.
          <AppText
            variant="amount"
            color={amountColor}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.amount}
          >
            {amount}
          </AppText>
        ) : null}
      </View>
      {chevron ? <Icon name="chevronRight" color={colors.textMuted} size={18} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={onPress}
    >
      {content}
    </Pressable>
  );
}

const useStyles = themed((colors) => ({
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pressed: { backgroundColor: colors.line },
  // With large text, a long amount goes below the title instead of squeezing it.
  main: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', minWidth: '50%' },
  urgent: { fontFamily: FONT.bold },
  amount: { marginLeft: 'auto', maxWidth: '100%', fontVariant: ['tabular-nums'] },
}));
