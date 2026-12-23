import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import type { CycleSavings, PocketSummary } from '@/domain/savings';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { FormScreen, PrimaryButton, SecondaryButton } from '../shared/formControls';
import { useFormAction } from '../shared/useFormAction';
import { loadSavings, setSavingsDone } from './savingsUseCases';

/** The savings pockets, their total, and the goal of this cycle (R10, R11). */
export function SavingsScreen() {
  const { data, reload } = useLoaded(loadSavings);

  if (!data) return null;

  return (
    <FormScreen>
      <View style={styles.summary}>
        <Text style={styles.detail}>Total savings</Text>
        <Text style={styles.total}>{formatEuros(data.totalCents)}</Text>
      </View>
      <CycleGoal cycle={data.cycle} onChanged={reload} />
      <View>
        <Text style={styles.heading}>Your pockets</Text>
        {data.open.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>
            No pockets yet. Create one to start saving.
          </Text>
        ) : (
          data.open.map((summary) => <PocketRow key={summary.pocket.id} summary={summary} />)
        )}
      </View>
      <PrimaryButton title="New pocket" onPress={() => router.navigate('/savings/new')} />
      {data.closed.length > 0 ? (
        <View>
          <Text style={styles.heading}>Closed</Text>
          {data.closed.map((summary) => (
            <PocketRow key={summary.pocket.id} summary={summary} />
          ))}
        </View>
      ) : null}
    </FormScreen>
  );
}

function CycleGoal({
  cycle,
  onChanged,
}: {
  cycle: CycleSavings | null;
  onChanged: () => Promise<unknown>;
}) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  if (!cycle) {
    return <Text style={styles.detail}>Record a salary to see your savings goal.</Text>;
  }
  if (cycle.goalCents === 0) {
    return <Text style={styles.detail}>This cycle has no savings goal.</Text>;
  }

  const setDone = (done: boolean) =>
    run(async () => {
      await setSavingsDone(db, done);
      await onChanged();
      return false;
    });

  return (
    <View style={styles.goal}>
      <Text style={styles.text}>
        Saved this cycle: {formatEuros(cycle.savedCents)} of {formatEuros(cycle.goalCents)}
      </Text>
      {cycle.done ? (
        <>
          <Text style={styles.reached}>You are done for this cycle.</Text>
          <SecondaryButton title="Undo" disabled={busy} onPress={() => setDone(false)} />
        </>
      ) : cycle.pendingCents > 0 ? (
        <>
          <Text style={styles.pending}>Still to save: {formatEuros(cycle.pendingCents)}</Text>
          <SecondaryButton
            title="Done for this cycle"
            disabled={busy}
            onPress={() => setDone(true)}
          />
        </>
      ) : (
        <Text style={styles.reached}>You reached your goal.</Text>
      )}
    </View>
  );
}

function PocketRow({ summary: { pocket, balanceCents } }: { summary: PocketSummary }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.row}
      onPress={() =>
        router.navigate({ pathname: '/savings/[id]', params: { id: String(pocket.id) } })
      }
    >
      <Text style={[styles.text, styles.name]}>{pocket.name}</Text>
      <Text style={styles.amount}>{formatEuros(balanceCents)}</Text>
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
  goal: { gap: 4 },
  text: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  pending: { fontSize: 18, fontWeight: '600', color: colors.text },
  reached: { fontSize: 16, fontWeight: '600', color: colors.moneyIn },
  heading: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { paddingVertical: 24, textAlign: 'center' },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { flex: 1 },
  amount: { fontSize: 16, fontWeight: '600', color: colors.text },
});
