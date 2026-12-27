import { Pressable, StyleSheet, Text } from 'react-native';

import { formatEuros } from '@/domain/money';
import type { PocketSummary } from '@/domain/savings';

import { colors } from '../colors';

interface Props {
  summary: PocketSummary;
  onPress: () => void;
}

/** A pocket in a list: its name and what it holds. */
export function PocketRow({ summary: { pocket, balanceCents }, onPress }: Props) {
  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={onPress}>
      <Text style={styles.name}>{pocket.name}</Text>
      {/* It shrinks instead of breaking in the middle of a number. */}
      <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
        {formatEuros(balanceCents)}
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
  name: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: '50%',
    minWidth: '50%',
    fontSize: 16,
    color: colors.text,
  },
  amount: {
    marginLeft: 'auto',
    maxWidth: '100%',
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
});
