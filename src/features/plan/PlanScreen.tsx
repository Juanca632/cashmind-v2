import { router, type Href } from 'expo-router';
import { use, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import { parsePercent } from '@/domain/planRules';
import type { FixedExpense } from '@/domain/types';

import { useLoaded } from '../cycle/useLoaded';
import { PrimaryButton, SecondaryButton, TextField } from '../shared/formControls';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { SetupStep } from '../shared/SetupStep';
import { StartDate } from '../shared/startDate';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { AppText } from '../ui/AppText';
import { LinkButton } from '../ui/Button';
import { Card, Empty, Note, SectionTitle } from '../ui/Card';
import { notify } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Row } from '../ui/Row';
import { TabHeader } from '../ui/Screen';
import { SPACE } from '../ui/theme';
import { themed } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';
import { FREQUENCY_LABELS } from './labels';
import { PlanSplitCard } from './PlanSplitCard';
import { loadPlan, saveSavingsPercent, type Plan } from './planUseCases';

/** The fixed costs, how much they weigh, and the savings % (R17, R23). */
export function PlanScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { data: plan, reload } = useLoaded(loadPlan);
  return (
    // iOS makes room in the list by itself, and scrolls to the field.
    <KeyboardAvoidingView
      behavior="padding"
      enabled={Platform.OS === 'android'}
      style={styles.screen}
    >
      <TabHeader title="Plan" />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        {plan ? <PlanForm plan={plan} reload={reload} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The keyboard of the savings % would cover the sheet. */
const openSheet = (href: Href) => {
  Keyboard.dismiss();
  router.navigate(href);
};
const addFixedCost = () => openSheet('/plan/fixed/new');

function PlanForm({ plan, reload }: { plan: Plan; reload: () => Promise<Plan | null> }) {
  const styles = useStyles();
  const startDate = use(StartDate);
  const savings = useSavingsPercent(plan, reload);

  // R18: without a cycle, I am still setting the app up.
  const settingUp = startDate !== null && plan.currentGoalCents === null;

  return (
    <>
      {settingUp ? (
        <Card>
          <SetupStep step={2} />
          <AppText variant="section" accessibilityRole="header">
            Set up your plan
          </AppText>
          <AppText>
            Save your savings % before you record your salary. For each fixed cost, enter its first
            payment since {formatDate(startDate)}: the app records the payments since then, so do
            not record them by hand.
          </AppText>
        </Card>
      ) : null}
      <PlanSplitCard plan={plan} />
      <PlanWarning plan={plan} />

      <SectionTitle title="Savings" />
      <SavingsField plan={plan} savings={savings} settingUp={settingUp} />

      {plan.fixedCosts.length === 0 ? (
        <>
          <SectionTitle title="Fixed costs" />
          <Empty
            icon="calendar"
            title="No fixed costs yet"
            detail="Add what you pay every month, such as the rent. The app sets the money aside and records each payment for you."
          >
            <SecondaryButton title="Add fixed cost" onPress={addFixedCost} />
          </Empty>
        </>
      ) : (
        <>
          <SectionTitle
            title="Fixed costs"
            action={{ title: 'Add', accessibilityLabel: 'Add fixed cost', onPress: addFixedCost }}
          />
          <Card rows>
            {plan.fixedCosts.map((cost) => (
              <FixedCostRow key={cost.id} cost={cost} />
            ))}
          </Card>
        </>
      )}
      {settingUp ? (
        <View style={styles.continue}>
          <PrimaryButton title="Continue" disabled={savings.busy} onPress={savings.saveAndLeave} />
        </View>
      ) : null}
    </>
  );
}

/** R23, R24: stays until the plan fits again. */
function PlanWarning({ plan: { check, savingsPercent, ...plan } }: { plan: Plan }) {
  if (!check) return null;
  if (!plan.salaryCoversFixedCosts) {
    return (
      <Note tint="danger" title="Your salary does not cover your fixed costs">
        Nothing can be saved: only 0 % fits. Lower or delete a fixed cost to have money left.
      </Note>
    );
  }
  if (check.ok) return null;
  return (
    <Note tint="budget" title={`Your savings of ${savingsPercent} % no longer fit`}>
      The new maximum is {check.maxSavingsPercent} %. Save a lower %, or lower a fixed cost.
    </Note>
  );
}

interface Problem {
  /** The problem is only shown with the plan it was about. */
  plan: Plan;
  error: string;
  /** R23: the highest % that fits, when that is the problem. */
  maxPercent?: number;
}

/**
 * The savings % as typed, and how to save it. The tab stays open behind the others, so what I
 * typed is kept, and the screen says that it is not saved. Without a draft, it shows the plan.
 */
function useSavingsPercent(plan: Plan, reload: () => Promise<Plan | null>) {
  const db = useDb();
  const saved = plan.savingsPercent?.toString() ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  // The screen stays open after saving, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});
  const text = draft ?? saved;

  function type(typed: string | null) {
    setDraft(typed);
    setProblem(null);
  }

  /** Saves it, or returns what is wrong. */
  async function save(): Promise<string | null> {
    const percent = parsePercent(text);
    if (percent === null) {
      const error = 'Enter a whole number from 0 to 100.';
      setProblem({ plan, error });
      return error;
    }
    const result = await saveSavingsPercent(db, percent);
    if (!result.saved) {
      const maxPercent = result.maxSavingsPercent;
      const error = `With your fixed costs, the maximum is ${maxPercent} %.`;
      setProblem({ plan, error, maxPercent });
      return error;
    }
    setProblem(null);
    haptics.saved();
    showToast(`Saved. Your goal is ${percent} % of your next salary.`);
    await reload();
    // Not if I typed something else in the meantime.
    setDraft((typed) => (typed === text ? null : typed));
    return null;
  }

  /** In the setup: a % that I typed is not lost, because the first salary would use the old one. */
  async function leave(): Promise<boolean> {
    const typed = text.trim();
    const error = typed === '' || typed === saved ? null : await save();
    if (error) {
      notify('Your savings % is not saved', error);
    } else {
      type(null);
      router.dismissTo('/');
    }
    return false;
  }

  return {
    text,
    saved,
    unsaved: text.trim() !== saved,
    problem: problem?.plan === plan ? problem : null,
    busy,
    type,
    save: () => run(async () => (await save(), false)),
    saveAndLeave: () => run(leave),
  };
}

interface SavingsFieldProps {
  plan: Plan;
  savings: ReturnType<typeof useSavingsPercent>;
  settingUp: boolean;
}

function SavingsField({ plan, savings, settingUp }: SavingsFieldProps) {
  const styles = useStyles();
  const { text, saved, unsaved, problem, busy, type, save } = savings;
  const { check, currentGoalCents } = plan;
  // The % that I typed, or the one of the plan, does not fit.
  const max = problem?.maxPercent ?? (check && !check.ok ? check.maxSavingsPercent : null);
  const canUseMax = max !== null && text.trim() !== String(max);
  const canGoBack = unsaved && saved !== '';
  const SaveButton = settingUp ? SecondaryButton : PrimaryButton;
  return (
    <Card>
      <TextField
        label="Savings (% of your salary)"
        accessibilityLabel="Savings %"
        value={text}
        onChangeText={type}
        keyboardType="number-pad"
        placeholder="0"
        error={problem?.error}
      />
      {unsaved && !problem ? (
        <AppText variant="label" color="budget">
          Not saved yet.{saved === '' ? '' : ` Your plan has ${saved} %.`}
        </AppText>
      ) : null}
      {canUseMax || canGoBack ? (
        <View style={styles.links}>
          {canUseMax ? (
            <LinkButton title={`Use ${max} %`} onPress={() => type(String(max))} />
          ) : null}
          {canGoBack ? (
            <LinkButton title={`Go back to ${saved} %`} onPress={() => type(null)} />
          ) : null}
        </View>
      ) : null}
      {check ? (
        <AppText color="textMuted">
          With your fixed costs, you can save up to {check.maxSavingsPercent} %.
        </AppText>
      ) : null}
      {currentGoalCents === null ? null : (
        <AppText color="textMuted">
          A new % applies from your next salary. This cycle keeps its goal of{' '}
          {formatEuros(currentGoalCents)}.
        </AppText>
      )}
      <SaveButton title="Save savings %" disabled={busy} onPress={save} />
    </Card>
  );
}

function FixedCostRow({ cost }: { cost: FixedExpense }) {
  const { id, name, category, frequency, nextDate, amountCents } = cost;
  return (
    <Row
      icon={CATEGORY_ICONS[category]}
      title={name}
      details={[
        `${CATEGORY_LABELS[category]} · ${FREQUENCY_LABELS[frequency]}`,
        `Next payment: ${formatDate(nextDate)}`,
      ]}
      amount={formatEuros(amountCents)}
      onPress={() => openSheet({ pathname: '/plan/fixed/[id]', params: { id: String(id) } })}
    />
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: SPACE.block, paddingTop: 8, paddingHorizontal: SPACE.screen },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  continue: { paddingTop: 8 },
}));
