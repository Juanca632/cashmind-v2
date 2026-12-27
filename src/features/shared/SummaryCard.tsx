import { StyleSheet, Text, View } from 'react-native';

import { formatEuros } from '@/domain/money';

import { colors } from '../colors';
import { MAX_TEXT_SCALE } from './textScale';

interface Props {
  title: string;
  amountCents: number;
  detail?: string;
}

/** An amount that stands out at the top of a screen or a section. */
export function SummaryCard({ title, amountCents, detail }: Props) {
  return (
    <View style={styles.card}>
      <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.title}>
        {title}
      </Text>
      {/* It shrinks instead of breaking in the middle of the amount. */}
      <Text
        style={styles.amount}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
      >
        {formatEuros(amountCents)}
      </Text>
      {detail ? (
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.detail}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 4,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center', color: colors.text },
  amount: { fontSize: 36, fontWeight: 'bold', color: colors.text },
  detail: { fontSize: 14, textAlign: 'center', color: colors.textMuted },
});
