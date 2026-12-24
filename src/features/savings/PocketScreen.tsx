import { router } from 'expo-router';
import { useCallback } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Db } from '@/data/db';
import { useDb } from '@/data/useDb';
import { pocketBalance } from '@/domain/balances';
import { EARLIEST_DATE } from '@/domain/dates';
import { formatEuros } from '@/domain/money';
import type { MoveDirection } from '@/domain/savings';
import type { Movement } from '@/domain/types';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { confirm } from '../shared/confirm';
import {
  DestructiveButton,
  FormScreen,
  PrimaryButton,
  SecondaryButton,
} from '../shared/formControls';
import { CATEGORY_LABELS } from '../shared/labels';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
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
  if (!data.found) return <Text style={styles.missing}>This pocket does not exist.</Text>;
  return <Pocket data={data.found} onChanged={reload} />;
}

function Pocket({ data, onChanged }: { data: PocketData; onChanged: () => Promise<unknown> }) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});
  const { pocket, balanceCents, movements } = data;
  const params = { id: String(pocket.id) };
  const move = (direction: MoveDirection) =>
    router.navigate({ pathname: '/savings/[id]/move', params: { ...params, direction } });

  async function close(): Promise<boolean> {
    // An empty pocket moves nothing, and closing can be undone, so there is nothing to confirm.
    const accepted =
      balanceCents === 0 ||
      (await confirm({
        title: `Close ${pocket.name}?`,
        message: `${formatEuros(balanceCents)} go back to your free balance. It counts as taking out savings.`,
        action: 'Close',
      }));
    if (!accepted) return false;
    await closeSavingsPocket(db, pocket.id);
    await onChanged();
    return false;
  }

  async function reopen(): Promise<boolean> {
    if (await reopenSavingsPocket(db, pocket.id)) {
      Alert.alert(
        `Another pocket is called ${pocket.name}`,
        'Rename that one before you reopen this one.',
      );
    }
    await onChanged();
    return false;
  }

  return (
    <FormScreen>
      <View style={styles.summary}>
        <Text style={styles.name}>{pocket.name}</Text>
        <Text style={styles.total}>{formatEuros(balanceCents)}</Text>
        {pocket.closedAt ? <Text style={styles.detail}>Closed</Text> : null}
      </View>
      {pocket.closedAt ? (
        <PrimaryButton title="Reopen" disabled={busy} onPress={() => run(reopen)} />
      ) : (
        <>
          <PrimaryButton title="Move money in" disabled={busy} onPress={() => move('in')} />
          <SecondaryButton title="Take money out" disabled={busy} onPress={() => move('out')} />
        </>
      )}
      <View>
        <Text style={styles.heading}>Movements</Text>
        {movements.length === 0 ? (
          <Text style={[styles.detail, styles.empty]}>No movements yet.</Text>
        ) : (
          movements.map((movement) => (
            <PocketMovement key={movement.id} movement={movement} pocketId={pocket.id} />
          ))
        )}
      </View>
      {pocket.closedAt ? null : (
        <>
          <SecondaryButton
            title="Rename"
            disabled={busy}
            onPress={() => router.navigate({ pathname: '/savings/[id]/edit', params })}
          />
          <DestructiveButton title="Close pocket" disabled={busy} onPress={() => run(close)} />
        </>
      )}
    </FormScreen>
  );
}

function PocketMovement({ movement, pocketId }: { movement: Movement; pocketId: number }) {
  const { id, date, kind, category, note, toPocketId } = movement;
  // The balance of this movement alone: positive when money comes into the pocket (D3).
  const signedCents = pocketBalance([movement], pocketId, EARLIEST_DATE);
  const moved = toPocketId ? 'Moved in' : 'Taken out';
  const title = category
    ? `Expense · ${CATEGORY_LABELS[category]}`
    : kind === 'opening'
      ? 'Opening balance'
      : moved;
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.row}
      onPress={() => router.navigate({ pathname: '/movements/[id]', params: { id: String(id) } })}
    >
      <View style={styles.rowText}>
        <Text style={styles.text}>{title}</Text>
        {note ? (
          <Text style={styles.detail} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
        <Text style={styles.detail}>{formatDate(date)}</Text>
      </View>
      <Text style={[styles.amount, signedCents > 0 && styles.moneyIn]}>
        {formatEuros(signedCents, { sign: true })}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  missing: { padding: 24, fontSize: 16, color: colors.text },
  summary: {
    padding: 20,
    gap: 4,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  name: { fontSize: 18, fontWeight: '600', color: colors.text },
  total: { fontSize: 36, fontWeight: 'bold', color: colors.text },
  text: { fontSize: 16, color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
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
  moneyIn: { color: colors.moneyIn },
});
