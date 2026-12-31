import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatEuros } from '@/domain/money';

import { colors } from '../colors';

interface Props {
  title: string;
  amountCents: number;
  /** A line under the title. */
  detail?: string;
  /** The detail is something that I should not miss. */
  urgent?: boolean;
  onPress: () => void;
}

/** Something with an amount in a list, such as a pocket. It opens its screen. */
export function AmountRow({ title, amountCents, detail, urgent, onPress }: Props) {
  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={onPress}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {detail ? <Text style={[styles.detail, urgent && styles.urgent]}>{detail}</Text> : null}
      </View>
      {/* It shrinks instead of breaking in the middle of a number. */}
      <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
        {formatEuros(amountCents)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    // With large text, a long amount goes below the name.
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', minWidth: '50%', gap: 2 },
  title: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  urgent: { fontWeight: '600', color: colors.danger },
  amount: {
    marginLeft: 'auto',
    maxWidth: '100%',
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
});
