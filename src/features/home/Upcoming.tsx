import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { UpcomingPayment } from '@/domain/upcoming';

import { colors } from '../colors';
import { AmountRow } from '../shared/AmountRow';
import { SecondaryButton } from '../shared/formControls';
import { MAX_TEXT_SCALE } from '../shared/textScale';
import { formatDate, formatDay } from '../shared/today';

/** FR-004: the movements below stay close. */
const SHOWN = 3;

function dateText({ date, status }: UpcomingPayment): string {
  if (status === 'today') return 'Today';
  // It can be from long ago, so it has its year.
  return status === 'overdue' ? `Overdue · ${formatDate(date)}` : formatDay(date);
}

function open({ source, id }: UpcomingPayment) {
  router.navigate({
    pathname: source === 'fixed' ? '/plan/fixed/[id]' : '/budgets/[id]',
    params: { id: String(id) },
  });
}

/** R29: what I have to pay in the next days, already in order. Nothing without payments. */
export function Upcoming({ payments }: { payments: readonly UpcomingPayment[] }) {
  const [showAll, setShowAll] = useState(false);
  if (payments.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        style={styles.heading}
      >
        Upcoming payments
      </Text>
      {(showAll ? payments : payments.slice(0, SHOWN)).map((payment) => (
        <AmountRow
          key={`${payment.source}-${payment.id}`}
          title={payment.name}
          detail={dateText(payment)}
          urgent={payment.status === 'overdue'}
          amountCents={payment.amountCents}
          onPress={() => open(payment)}
        />
      ))}
      {payments.length > SHOWN ? (
        <View style={styles.more}>
          <SecondaryButton
            title={showAll ? 'Show fewer' : `Show all ${payments.length}`}
            onPress={() => setShowAll(!showAll)}
          />
        </View>
      ) : null}
      {/* The rows below look the same, but they already happened. */}
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        style={[styles.heading, styles.next]}
      >
        Movements
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, paddingTop: 8 },
  heading: { fontSize: 18, fontWeight: '600', color: colors.text },
  more: { paddingTop: 12 },
  next: { paddingTop: 24 },
});
