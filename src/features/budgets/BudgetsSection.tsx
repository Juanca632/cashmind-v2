import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import type { BudgetsSummary } from '@/domain/budgets';

import { colors } from '../colors';
import { AmountRow } from '../shared/AmountRow';
import { PrimaryButton } from '../shared/formControls';
import { SummaryCard } from '../shared/SummaryCard';
import { formatDate } from '../shared/today';

/** R16: the open budgets and their total. */
export function BudgetsSection({ data }: { data: BudgetsSummary }) {
  return (
    <>
      <SummaryCard title="Total in budgets" amountCents={data.totalCents} />
      <View>
        <Text style={styles.heading}>Budgets</Text>
        {data.open.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>
            No budgets. Create one to set money aside for a payment.
          </Text>
        ) : (
          data.open.map(({ pocket, balanceCents }) => (
            <AmountRow
              key={pocket.id}
              title={pocket.name}
              amountCents={balanceCents}
              detail={pocket.dueDate ? `For ${formatDate(pocket.dueDate)}` : undefined}
              onPress={() =>
                router.navigate({
                  pathname: '/budgets/[id]',
                  params: { id: String(pocket.id) },
                })
              }
            />
          ))
        )}
      </View>
      <PrimaryButton title="New budget" onPress={() => router.navigate('/budgets/new')} />
    </>
  );
}

const styles = StyleSheet.create({
  detail: { fontSize: 14, color: colors.textMuted },
  heading: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { paddingVertical: 24, textAlign: 'center' },
});
