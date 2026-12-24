import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { listPockets } from '@/data/pockets';
import { useDb } from '@/data/useDb';
import { centsToInput, parseEuros } from '@/domain/money';
import {
  needsCategory,
  RECORDABLE_KINDS,
  validateMovement,
  type MovementErrors,
  type RecordableKind,
} from '@/domain/movementRules';
import { payingPockets } from '@/domain/savings';
import {
  CATEGORIES,
  type Category,
  type Movement,
  type MovementKind,
  type Pocket,
} from '@/domain/types';

import { colors } from '../colors';
import { problemText } from '../savings/problemText';
import { confirm } from '../shared/confirm';
import {
  DateField,
  DestructiveButton,
  FormScreen,
  Options,
  PrimaryButton,
  TextField,
} from '../shared/formControls';
import { CATEGORY_LABELS } from '../shared/labels';
import { effectText } from '../shared/preview';
import { today, toLocalDate } from '../shared/today';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { useFormAction } from '../shared/useFormAction';
import { KIND_LABELS } from './labels';
import {
  editMovement,
  findProblem,
  newDraft,
  previewChange,
  recordMovement,
  removeMovement,
} from './movementUseCases';

interface Props {
  /** The movement to edit; without it, the form records a new one. */
  movement?: Movement;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** The option of "Paid from" that is not a pocket. */
const FREE = 'free';

export function MovementForm({ movement, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [newKind, setNewKind] = useState<RecordableKind>('expense');
  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [date, setDate] = useState(movement?.date ?? today());
  const [pickedCategory, setPickedCategory] = useState<Category | null>(movement?.category ?? null);
  const [note, setNote] = useState(movement?.note ?? '');
  const [fromPocketId, setFromPocketId] = useState(movement?.fromPocketId ?? null);
  const [pockets, setPockets] = useState<Pocket[]>([]);
  const [errors, setErrors] = useState<MovementErrors>({});
  /** Why the money cannot come out of the chosen pocket (R26). */
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listPockets(db).then(
      (found) => active && setPockets(found),
      // Without pockets, the form still records from the free balance.
      () => {},
    );
    return () => {
      active = false;
    };
  }, [db]);

  const kind: MovementKind = movement?.kind ?? newKind;
  const category = needsCategory(kind) ? pickedCategory : null;
  const names = new Map(pockets.map(({ id, name }) => [id, name]));
  /** Open savings pockets, and the one that already pays this expense. */
  const paying = payingPockets(pockets, movement?.fromPocketId ?? null);

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const found = validateMovement({ kind, amountCents, date, category }, today(), firstDate);
    setErrors(found);
    setProblem(null);
    if (amountCents === null || Object.keys(found).length > 0) return false;

    const changes = {
      amountCents,
      date,
      category,
      note,
      fromPocketId: kind === 'expense' ? fromPocketId : null,
    };
    if (!movement) {
      const draft = newDraft({ kind: newKind, ...changes });
      const cannot = await findProblem(db, draft);
      if (cannot) {
        setProblem(problemText(cannot, draft, names));
        return false;
      }
      const { salaryCoversFixedCosts } = await recordMovement(db, { kind: newKind, ...changes });
      if (!salaryCoversFixedCosts) {
        Alert.alert(
          'Your salary does not cover your fixed costs',
          'The salary is saved. This cycle has no savings goal.',
        );
      }
      return true;
    }
    const preview = await previewChange(db, movement.id, changes);
    if (preview.problem) {
      setProblem(problemText(preview.problem, { ...movement, ...changes }, names));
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
      Alert.alert('This movement cannot be deleted', problemText(preview.problem, null, names));
      return false;
    }
    const message = [
      preview.deletesCycle && 'The cycle this salary started is deleted too.',
      preview.previousCycle && effectText(preview),
      'This cannot be undone.',
    ];
    const accepted = await confirm({
      title: 'Delete this movement?',
      message: message.filter(Boolean).join(' '),
      action: 'Delete',
      destructive: true,
    });
    if (!accepted) return false;
    await removeMovement(db, id);
    return true;
  }

  return (
    <FormScreen>
      {movement ? (
        <Text style={styles.kind}>{KIND_LABELS[kind]}</Text>
      ) : (
        <Options
          label="Type"
          options={RECORDABLE_KINDS}
          labels={KIND_LABELS}
          selected={newKind}
          onSelect={setNewKind}
        />
      )}
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        autoFocus={!movement}
        error={errors.amount && 'Enter an amount above 0, with at most 2 decimals.'}
      />
      {needsCategory(kind) ? (
        <Options
          label="Category"
          options={CATEGORIES}
          labels={CATEGORY_LABELS}
          selected={pickedCategory}
          onSelect={setPickedCategory}
          error={errors.category && 'Choose a category.'}
        />
      ) : null}
      {kind === 'expense' && paying.length > 0 ? (
        <Options
          label="Paid from"
          options={[FREE, ...paying.map(({ id }) => String(id))]}
          labels={{
            [FREE]: 'Free balance',
            ...Object.fromEntries(paying.map(({ id, name }) => [String(id), name])),
          }}
          selected={fromPocketId === null ? FREE : String(fromPocketId)}
          onSelect={(option) => setFromPocketId(option === FREE ? null : Number(option))}
          error={problem ?? undefined}
        />
      ) : null}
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
  kind: { fontSize: 20, fontWeight: '600', color: colors.text },
});
