import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import { parsePercent } from '@/domain/planRules';
import type { FixedExpense } from '@/domain/types';

import { colors } from '../colors';
import { FormScreen, PrimaryButton, TextField } from '../shared/formControls';
import { CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { FREQUENCY_LABELS } from './labels';
import { loadPlan, saveSavingsPercent, type Plan } from './planUseCases';

/** The fixed costs, how much they weigh, and the savings % (R17, R23). */
export function PlanScreen() {
  const db = useDb();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<unknown>(null);

  // Runs on the first visit and every time the form closes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadPlan(db).then(
        (loaded) => active && setPlan(loaded),
        (e: unknown) => active && setError(e),
      );
      return () => {
        active = false;
      };
    }, [db]),
  );

  async function reload(): Promise<Plan> {
    const loaded = await loadPlan(db);
    setPlan(loaded);
    return loaded;
  }

  if (error) throw error;
  if (!plan) return null;

  return (
    <FormScreen>
      <View style={styles.summary}>
        <Text style={styles.detail}>Fixed costs</Text>
        <Text style={styles.total}>{formatEuros(plan.totalCents)}</Text>
        {plan.check ? (
          <>
            <Text style={styles.text}>{plan.check.fixedPercent} % of your salary</Text>
            <Text style={styles.text}>You can save up to {plan.check.maxSavingsPercent} %</Text>
          </>
        ) : (
          <Text style={[styles.detail, styles.centered]}>
            Record a salary to see how much your fixed costs weigh and the most you can save.
          </Text>
        )}
      </View>
      <PlanWarning plan={plan} />

      <SavingsField plan={plan} onSaved={reload} />

      <View>
        <Text style={styles.heading}>Your fixed costs</Text>
        {plan.fixedCosts.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>No fixed costs yet. Add your first one.</Text>
        ) : (
          plan.fixedCosts.map((cost) => <FixedCostRow key={cost.id} cost={cost} />)
        )}
      </View>
      <PrimaryButton title="Add fixed cost" onPress={() => router.navigate('/plan/fixed/new')} />
    </FormScreen>
  );
}

/** R23, R24: stays until the plan fits again. */
function PlanWarning({ plan: { check, savingsPercent, ...plan } }: { plan: Plan }) {
  if (!check) return null;
  let text: string;
  if (!plan.salaryCoversFixedCosts) {
    text = 'Your salary does not cover your fixed costs. Nothing can be saved: only 0 % fits.';
  } else if (!check.ok) {
    text = `Your savings of ${savingsPercent} % no longer fit. The new maximum is ${check.maxSavingsPercent} %.`;
  } else {
    return null;
  }
  return (
    <Text accessibilityRole="alert" style={styles.warning}>
      {text}
    </Text>
  );
}

function SavingsField({ plan, onSaved }: { plan: Plan; onSaved: () => Promise<Plan> }) {
  const db = useDb();
  const [text, setText] = useState(plan.savingsPercent?.toString() ?? '');
  /** The answer to the last save. It is only shown with the plan it was about. */
  const [answer, setAnswer] = useState<{ plan: Plan; error?: string } | null>(null);
  const current = answer?.plan === plan ? answer : null;
  // The screen stays open after saving, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function save(): Promise<boolean> {
    const percent = parsePercent(text);
    if (percent === null) {
      setAnswer({ plan, error: 'Enter a whole number from 0 to 100.' });
      return false;
    }
    const result = await saveSavingsPercent(db, percent);
    if (result.saved) {
      setAnswer({ plan: await onSaved() });
    } else {
      const error = `With your fixed costs, the maximum is ${result.maxSavingsPercent} %.`;
      setAnswer({ plan, error });
    }
    return false;
  }

  return (
    <View style={styles.savings}>
      <TextField
        label="Savings (% of your salary)"
        accessibilityLabel="Savings %"
        value={text}
        onChangeText={(typed) => {
          setText(typed);
          setAnswer(null);
        }}
        keyboardType="number-pad"
        placeholder="0"
        error={current?.error}
      />
      {plan.currentGoalCents === null ? null : (
        <Text style={styles.detail}>
          A new % applies from your next salary. This cycle keeps its goal of{' '}
          {formatEuros(plan.currentGoalCents)}.
        </Text>
      )}
      {current && !current.error ? (
        <Text accessibilityLiveRegion="polite" style={styles.saved}>
          Saved.
        </Text>
      ) : null}
      <PrimaryButton title="Save savings %" disabled={busy} onPress={() => run(save)} />
    </View>
  );
}

function FixedCostRow({ cost }: { cost: FixedExpense }) {
  const { id, name, category, frequency, nextDate, amountCents } = cost;
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.row}
      onPress={() => router.navigate({ pathname: '/plan/fixed/[id]', params: { id: String(id) } })}
    >
      <View style={styles.rowText}>
        <Text style={styles.text}>{name}</Text>
        <Text style={styles.detail}>
          {CATEGORY_LABELS[category]} · {FREQUENCY_LABELS[frequency]}
        </Text>
        <Text style={styles.detail}>Next payment: {formatDate(nextDate)}</Text>
      </View>
      <Text style={styles.amount}>{formatEuros(amountCents)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  summary: {
    padding: 20,
    gap: 4,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  total: { fontSize: 36, fontWeight: 'bold', color: colors.text },
  text: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  centered: { textAlign: 'center' },
  warning: { fontSize: 16, fontWeight: '600', color: colors.danger },
  savings: { gap: 12 },
  saved: { fontSize: 14, fontWeight: '600', color: colors.moneyIn },
  heading: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { paddingVertical: 24, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowText: { flex: 1, gap: 2 },
  amount: { fontSize: 16, fontWeight: '600', color: colors.text },
});
