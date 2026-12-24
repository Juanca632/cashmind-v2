import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { moveDraft, type MoveDirection } from '@/domain/savings';
import type { Movement, Pocket } from '@/domain/types';

import { colors } from '../colors';
import {
  editMovement,
  findProblem,
  previewChange,
  removeMovement,
} from '../movements/movementUseCases';
import { confirm } from '../shared/confirm';
import {
  DateField,
  DestructiveButton,
  FormScreen,
  PrimaryButton,
  TextField,
} from '../shared/formControls';
import { effectText } from '../shared/preview';
import { today, toLocalDate } from '../shared/today';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { useFormAction } from '../shared/useFormAction';
import { problemText } from './problemText';
import { recordMove } from './savingsUseCases';

interface Props {
  pocket: Pocket;
  direction: MoveDirection;
  /** The most that can be moved, to show it on a new move. */
  availableCents?: number;
  /** The move to edit; without it, the form records a new one. */
  movement?: Movement;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** R11: moves money into a savings pocket, or takes it out. The pocket and direction are fixed. */
export function MoveForm({ pocket, direction, availableCents, movement, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [date, setDate] = useState(movement?.date ?? today());
  const [note, setNote] = useState(movement?.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});
  /** Why the money cannot be moved. */
  const [problem, setProblem] = useState<string | null>(null);

  const names = new Map([[pocket.id, pocket.name]]);

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const fields = { kind: 'transfer', amountCents, date, category: null } as const;
    const found = validateMovement(fields, today(), firstDate);
    setErrors(found);
    setProblem(null);
    if (amountCents === null || Object.keys(found).length > 0) return false;

    const draft = moveDraft(pocket.id, direction, { amountCents, date, note });
    if (!movement) {
      const cannot = await findProblem(db, draft);
      if (cannot) {
        setProblem(problemText(cannot, draft, names));
        return false;
      }
      await recordMove(db, { pocketId: pocket.id, direction, amountCents, date, note });
      return true;
    }

    const changes = { amountCents, date, category: null, note };
    const preview = await previewChange(db, movement.id, changes);
    if (preview.problem) {
      setProblem(problemText(preview.problem, draft, names));
      return false;
    }
    if (preview.previousCycle) {
      const accepted = await confirm({
        title: 'Change a previous cycle?',
        message: `${effectText(preview)} Continue?`,
        action: 'Continue',
      });
      if (!accepted) return false;
    }
    await editMovement(db, movement.id, changes);
    return true;
  }

  async function remove(id: number): Promise<boolean> {
    const preview = await previewChange(db, id, null);
    if (preview.problem) {
      Alert.alert('This move cannot be deleted', problemText(preview.problem, null, names));
      return false;
    }
    const accepted = await confirm({
      title: 'Delete this move?',
      message: `${effectText(preview)} This cannot be undone.`,
      action: 'Delete',
      destructive: true,
    });
    if (!accepted) return false;
    await removeMovement(db, id);
    return true;
  }

  return (
    <FormScreen>
      <View style={styles.header}>
        <Text style={styles.title}>
          {direction === 'in' ? `Move to ${pocket.name}` : `Take out of ${pocket.name}`}
        </Text>
        {availableCents === undefined ? null : (
          <Text style={styles.detail}>
            {direction === 'in' ? 'Free balance' : `In ${pocket.name}`}:{' '}
            {formatEuros(availableCents)}
          </Text>
        )}
      </View>
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        autoFocus={!movement}
        error={
          errors.amount
            ? 'Enter an amount above 0, with at most 2 decimals.'
            : (problem ?? undefined)
        }
      />
      <DateField
        label="Date"
        value={date}
        onChange={setDate}
        minimumDate={toLocalDate(firstDate)}
        maximumDate={new Date()}
        error={dateErrorText(errors.date, firstDate)}
      />
      <TextField
        label="Note (optional)"
        accessibilityLabel="Note"
        value={note}
        onChangeText={setNote}
      />
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
      {movement ? (
        <DestructiveButton
          title="Delete"
          disabled={busy}
          onPress={() => run(() => remove(movement.id))}
        />
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  title: { fontSize: 20, fontWeight: '600', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
});
