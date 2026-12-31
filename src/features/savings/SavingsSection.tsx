import { router } from 'expo-router';
import { View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';
import { savedShare, type CycleSavings, type PocketSummary } from '@/domain/savings';

import { AmountRow } from '../shared/AmountRow';
import { PrimaryButton, SecondaryButton } from '../shared/formControls';
import { useFormAction } from '../shared/useFormAction';
import { AppText } from '../ui/AppText';
import { Card, Empty, ProgressBar, SectionTitle } from '../ui/Card';
import { haptics } from '../ui/haptics';
import { showToast } from '../ui/Toast';
import { changeText } from './changeText';
import { setSavingsDone, type SavingsData } from './savingsUseCases';

const openPocket = (id: number) =>
  router.navigate({ pathname: '/savings/[id]', params: { id: String(id) } });

const newPocket = () => router.navigate('/savings/new');

/** The open savings pockets (R10). */
export function SavingsSection({ data }: { data: SavingsData }) {
  if (data.open.length === 0) {
    return (
      <>
        <SectionTitle title="Savings pockets" />
        <Empty
          icon="wallet"
          title="No pockets yet"
          detail="A pocket keeps your savings apart, for example for a trip. Create one to start saving."
        >
          <PrimaryButton title="New pocket" onPress={newPocket} />
        </Empty>
      </>
    );
  }
  return (
    <>
      <SectionTitle title="Savings pockets" action={{ title: 'New pocket', onPress: newPocket }} />
      <Card rows>
        {data.open.map((summary) => (
          <PocketRow
            key={summary.pocket.id}
            summary={summary}
            detail={changeText(data.changes.get(summary.pocket.id))}
          />
        ))}
      </Card>
    </>
  );
}

/** The closed savings pockets, or nothing. */
export function ClosedPockets({ closed }: { closed: PocketSummary[] }) {
  if (closed.length === 0) return null;
  return (
    <>
      <SectionTitle title="Closed savings pockets" />
      <Card rows>
        {closed.map((summary) => (
          <PocketRow key={summary.pocket.id} summary={summary} />
        ))}
      </Card>
    </>
  );
}

function PocketRow({ summary, detail }: { summary: PocketSummary; detail?: string }) {
  const { pocket, balanceCents } = summary;
  return (
    <AmountRow
      icon="wallet"
      tint="savings"
      title={pocket.name}
      detail={detail}
      amountCents={balanceCents}
      onPress={() => openPocket(pocket.id)}
    />
  );
}

interface CycleGoalProps {
  cycle: CycleSavings | null;
  onChanged: () => Promise<unknown>;
}

/** R11: what I have saved this cycle, and what is still to save. */
export function CycleGoal({ cycle, onChanged }: CycleGoalProps) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  if (!cycle || cycle.goalCents === 0) {
    return (
      <Card>
        <AppText color="textMuted">
          {cycle ? 'This cycle has no savings goal.' : 'Record a salary to see your savings goal.'}
        </AppText>
      </Card>
    );
  }

  const setDone = (done: boolean) =>
    run(async () => {
      await setSavingsDone(db, done);
      await onChanged();
      haptics.saved();
      showToast(done ? 'Savings done for this cycle.' : 'Your savings goal is back.');
      return false;
    });

  const { done, pendingCents, savedCents, goalCents } = cycle;
  const reached = done || pendingCents === 0;
  return (
    <Card>
      <View accessibilityLiveRegion="polite">
        <AppText variant="section" color={reached ? 'savings' : 'text'}>
          {done
            ? 'You are done for this cycle.'
            : reached
              ? 'You reached your goal.'
              : `${formatEuros(pendingCents)} still to save`}
        </AppText>
        <AppText variant="detail" color="textMuted">
          {formatEuros(savedCents)} of {formatEuros(goalCents)} saved this cycle
        </AppText>
      </View>
      <ProgressBar share={savedShare(cycle)} />
      {done ? (
        <SecondaryButton title="Undo" disabled={busy} onPress={() => setDone(false)} />
      ) : reached ? null : (
        <SecondaryButton
          title="Done for this cycle"
          disabled={busy}
          onPress={() => setDone(true)}
        />
      )}
    </Card>
  );
}
