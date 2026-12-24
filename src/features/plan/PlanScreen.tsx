import { router } from 'expo-router';
import { use, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import { parsePercent } from '@/domain/planRules';
import type { FixedExpense } from '@/domain/types';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { FormScreen, PrimaryButton, SecondaryButton, TextField } from '../shared/formControls';
import { CATEGORY_LABELS } from '../shared/labels';
import { StartDate } from '../shared/startDate';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { FREQUENCY_LABELS } from './labels';
import { loadPlan, saveSavingsPercent, type Plan } from './planUseCases';

/** The fixed costs, how much they weigh, and the savings % (R17, R23). */
export function PlanScreen() {
  const { data: plan, reload } = useLoaded(loadPlan);
  return plan ? <PlanForm plan={plan} reload={reload} /> : null;
}

function PlanForm({ plan, reload }: { plan: Plan; reload: () => Promise<Plan> }) {
  const startDate = use(StartDate);
  const savings = useSavingsPercent(plan, reload);

  // R18: without a cycle, I am still setting the app up.
  const settingUp = startDate !== null && plan.currentGoalCents === null;

  return (
    <FormScreen>
      {settingUp ? (
        <Text style={styles.text}>
          Save your savings % before you record your salary. For each fixed cost, enter its first
          payment since {formatDate(startDate)}: the app records the payments since then, so do not
          record them by hand.
        </Text>
      ) : null}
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
        <Text style={styles.text}>Set aside now: {formatEuros(plan.setAsideCents)}</Text>
      </View>
      <PlanWarning plan={plan} />

      <SavingsField plan={plan} savings={savings} />

      <View>
        <Text style={styles.heading}>Your fixed costs</Text>
        {plan.fixedCosts.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>No fixed costs yet. Add your first one.</Text>
        ) : (
          plan.fixedCosts.map((cost) => <FixedCostRow key={cost.id} cost={cost} />)
        )}
      </View>
      <PrimaryButton title="Add fixed cost" onPress={() => router.navigate('/plan/fixed/new')} />
      {settingUp ? (
        <SecondaryButton title="Continue" disabled={savings.busy} onPress={savings.saveAndLeave} />
      ) : null}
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

/** The savings % as typed, and how to save it. */
function useSavingsPercent(plan: Plan, onSaved: () => Promise<Plan>) {
  const db = useDb();
  const [text, setText] = useState(plan.savingsPercent?.toString() ?? '');
  /** The answer to the last save. It is only shown with the plan it was about. */
  const [answer, setAnswer] = useState<{ plan: Plan; error?: string } | null>(null);
  const current = answer?.plan === plan ? answer : null;
  // The screen stays open after saving, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  /** Saves it, or returns what is wrong. */
  async function save(): Promise<string | null> {
    const percent = parsePercent(text);
    let error: string | null = null;
    if (percent === null) {
      error = 'Enter a whole number from 0 to 100.';
    } else {
      const result = await saveSavingsPercent(db, percent);
      if (!result.saved) {
        error = `With your fixed costs, the maximum is ${result.maxSavingsPercent} %.`;
      }
    }
    setAnswer(error === null ? { plan: await onSaved() } : { plan, error });
    return error;
  }

  /** In the setup: a % that I typed is not lost, because the first salary would use the old one. */
  async function leave(): Promise<boolean> {
    const typed = text.trim();
    const error = typed === '' || typed === plan.savingsPercent?.toString() ? null : await save();
    if (error) Alert.alert('Your savings % is not saved', error);
    else router.dismissTo('/');
    return false;
  }

  return {
    text,
    current,
    busy,
    type(typed: string) {
      setText(typed);
      setAnswer(null);
    },
    save: () => run(async () => (await save(), false)),
    saveAndLeave: () => run(leave),
  };
}

function SavingsField({
  plan,
  savings: { text, current, busy, type, save },
}: {
  plan: Plan;
  savings: ReturnType<typeof useSavingsPercent>;
}) {
  return (
    <View style={styles.savings}>
      <TextField
        label="Savings (% of your salary)"
        accessibilityLabel="Savings %"
        value={text}
        onChangeText={type}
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
      <PrimaryButton title="Save savings %" disabled={busy} onPress={save} />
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
