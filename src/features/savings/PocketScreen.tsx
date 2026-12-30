import { router, Stack } from 'expo-router';
import { useCallback } from 'react';

import type { Db } from '@/data/db';
import { useDb } from '@/data/useDb';
import { pocketBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { formatEuros } from '@/domain/money';
import type { MoveDirection } from '@/domain/savings';
import type { Movement } from '@/domain/types';

import { useLoaded } from '../cycle/useLoaded';
import { KIND_ICONS, KIND_LABELS } from '../movements/labels';
import { MissingScreen } from '../shared/Missing';
import { DestructiveButton, PrimaryButton, SecondaryButton } from '../shared/formControls';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { SummaryCard } from '../shared/SummaryCard';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { ButtonPair } from '../ui/Button';
import { Card, Empty, SectionTitle } from '../ui/Card';
import { confirm, notify } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import type { IconName } from '../ui/Icon';
import { Row } from '../ui/Row';
import { ScrollScreen } from '../ui/Screen';
import { showToast } from '../ui/Toast';
import { changeText } from './changeText';
import {
  closeSavingsPocket,
  loadPocket,
  reopenSavingsPocket,
  type PocketData,
} from './savingsUseCases';

/** One savings pocket: what it holds, its movements and what I can do with it (R10). */
export function PocketScreen({ id }: { id: number }) {
  const load = useCallback(
    async (db: Db): Promise<{ found: PocketData | null }> => ({ found: await loadPocket(db, id) }),
    [id],
  );
  const { data, reload } = useLoaded(load);

  if (!data) return null;
  if (!data.found) {
    return (
      <MissingScreen
        title="This pocket does not exist."
        detail="Your open and closed pockets are in the Pockets tab."
      />
    );
  }
  return <Pocket data={data.found} onChanged={reload} />;
}

function Pocket({ data, onChanged }: { data: PocketData; onChanged: () => Promise<unknown> }) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});
  const { pocket, balanceCents, changeCents, movements } = data;
  const params = { id: String(pocket.id) };
  const move = (direction: MoveDirection) =>
    router.navigate({ pathname: '/savings/[id]/move', params: { ...params, direction } });

  async function close(): Promise<boolean> {
    // An empty pocket moves nothing, and closing can be undone, so there is nothing to confirm.
    const empty = balanceCents === 0;
    const held = formatEuros(balanceCents);
    const accepted =
      empty ||
      (await confirm({
        title: `Close ${pocket.name}?`,
        message: `${held} go back to your free balance. It counts as taking out savings.`,
        action: 'Close pocket',
        destructive: true,
      }));
    if (!accepted) return false;
    await closeSavingsPocket(db, pocket.id);
    await onChanged();
    haptics.saved();
    showToast(
      empty
        ? `${pocket.name} is closed.`
        : `${pocket.name} is closed. ${held} are back in your free balance.`,
    );
    return false;
  }

  async function reopen(): Promise<boolean> {
    const taken = await reopenSavingsPocket(db, pocket.id);
    await onChanged();
    if (taken) {
      notify(
        `Another pocket is called ${pocket.name}`,
        'Rename that one before you reopen this one.',
      );
    } else {
      haptics.saved();
      showToast(`${pocket.name} is open again.`);
    }
    return false;
  }

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: pocket.name }} />
      <SummaryCard
        icon="wallet"
        title="In this pocket"
        amountCents={balanceCents}
        detail={pocket.closedAt ? 'Closed' : changeText(changeCents)}
      />
      {pocket.closedAt ? (
        <PrimaryButton title="Reopen" disabled={busy} onPress={() => run(reopen)} />
      ) : (
        <ButtonPair>
          <PrimaryButton title="Move money in" disabled={busy} onPress={() => move('in')} />
          <SecondaryButton title="Take money out" disabled={busy} onPress={() => move('out')} />
        </ButtonPair>
      )}
      <SectionTitle title="Movements" />
      {movements.length === 0 ? (
        <Empty
          icon="list"
          title="No movements yet"
          detail="The money that you move in, take out or spend from this pocket will show here."
        />
      ) : (
        <Card rows>
          {movements.map((movement) => (
            <PocketMovement key={movement.id} movement={movement} pocketId={pocket.id} />
          ))}
        </Card>
      )}
      {pocket.closedAt ? null : (
        <>
          <Card rows>
            <Row
              icon="edit"
              tint="savings"
              title="Rename"
              onPress={
                busy ? undefined : () => router.navigate({ pathname: '/savings/[id]/edit', params })
              }
            />
          </Card>
          <DestructiveButton title="Close pocket" disabled={busy} onPress={() => run(close)} />
        </>
      )}
    </ScrollScreen>
  );
}

function titleAndIcon({ kind, category, toPocketId }: Movement): [string, IconName] {
  if (category) {
    return [`${KIND_LABELS[kind]} · ${CATEGORY_LABELS[category]}`, CATEGORY_ICONS[category]];
  }
  if (kind !== 'transfer') return [KIND_LABELS[kind], KIND_ICONS[kind]];
  return toPocketId === null ? ['Taken out', 'arrowUp'] : ['Moved in', 'arrowDown'];
}

function PocketMovement({ movement, pocketId }: { movement: Movement; pocketId: number }) {
  const { id, date, kind, note } = movement;
  // The balance of this movement alone: positive when money comes into the pocket (D3).
  const signedCents = pocketBalance([movement], pocketId, EARLIEST_DATE);
  const [title, icon] = titleAndIcon(movement);
  return (
    <Row
      icon={icon}
      tint={kind === 'expense' ? 'expense' : 'savings'}
      title={title}
      details={[note, formatDate(date)]}
      amount={formatEuros(signedCents, { sign: true })}
      amountColor={signedCents > 0 ? 'savings' : 'text'}
      onPress={() => router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } })}
    />
  );
}
