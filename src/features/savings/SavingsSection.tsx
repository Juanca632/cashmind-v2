import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import type { CycleSavings, PocketSummary } from '@/domain/savings';

import { colors } from '../colors';
import { PrimaryButton, SecondaryButton } from '../shared/formControls';
import { AmountRow } from '../shared/AmountRow';
import { SummaryCard } from '../shared/SummaryCard';
import { useFormAction } from '../shared/useFormAction';
import { setSavingsDone, type SavingsData } from './savingsUseCases';

interface Props {
  data: SavingsData;
  onChanged: () => Promise<unknown>;
}

const openPocket = (id: number) =>
  router.navigate({ pathname: '/savings/[id]', params: { id: String(id) } });

/** The open savings pockets, their total, and the goal of this cycle (R10, R11). */
export function SavingsSection({ data, onChanged }: Props) {
  return (
    <>
      <SummaryCard title="Total savings" amountCents={data.totalCents} />
      <CycleGoal cycle={data.cycle} onChanged={onChanged} />
      <View>
        <Text style={styles.heading}>Savings pockets</Text>
        {data.open.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>
            No pockets yet. Create one to start saving.
          </Text>
        ) : (
          data.open.map((summary) => <Row key={summary.pocket.id} summary={summary} />)
        )}
      </View>
      <PrimaryButton title="New savings pocket" onPress={() => router.navigate('/savings/new')} />
    </>
  );
}

/** The closed savings pockets, or nothing. */
export function ClosedPockets({ closed }: { closed: PocketSummary[] }) {
  if (closed.length === 0) return null;
  return (
    <View>
      <Text style={styles.heading}>Closed savings pockets</Text>
      {closed.map((summary) => (
        <Row key={summary.pocket.id} summary={summary} />
      ))}
    </View>
  );
}

function Row({ summary }: { summary: PocketSummary }) {
  const { pocket, balanceCents } = summary;
  return (
    <AmountRow
      title={pocket.name}
      amountCents={balanceCents}
      onPress={() => openPocket(pocket.id)}
    />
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

const styles = StyleSheet.create({
  goal: { gap: 8 },
  text: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  pending: { fontSize: 18, fontWeight: '600', color: colors.text },
  reached: { fontSize: 16, fontWeight: '600', color: colors.moneyIn },
  heading: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { paddingVertical: 24, textAlign: 'center' },
});
