import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDb } from '@/data/useDb';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import {
  needsCategory,
  RECORDABLE_KINDS,
  validateMovement,
  type MovementErrors,
  type RecordableKind,
} from '@/domain/movementRules';
import { CATEGORIES, type Category, type Movement, type MovementKind } from '@/domain/types';

import { colors } from '../colors';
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
import { today } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { KIND_LABELS } from './labels';
import {
  editMovement,
  previewChange,
  recordMovement,
  removeMovement,
  type Preview,
} from './movementUseCases';

interface Props {
  /** The movement to edit; without it, the form records a new one. */
  movement?: Movement;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** R27: "This change modifies your current balance by +35 €." */
function effectText({ effectCents }: Preview): string {
  return effectCents === 0
    ? 'This change does not modify your current balance.'
    : `This change modifies your current balance by ${formatEuros(effectCents, { sign: true })}.`;
}

export function MovementForm({ movement, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);

  const [newKind, setNewKind] = useState<RecordableKind>('expense');
  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [date, setDate] = useState(movement?.date ?? today());
  const [pickedCategory, setPickedCategory] = useState<Category | null>(movement?.category ?? null);
  const [note, setNote] = useState(movement?.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});

  const kind: MovementKind = movement?.kind ?? newKind;
  const category = needsCategory(kind) ? pickedCategory : null;

  async function save(): Promise<boolean> {
    const amountCents = parseEuros(amount);
    const found = validateMovement({ kind, amountCents, date, category }, today());
    setErrors(found);
    if (amountCents === null || Object.keys(found).length > 0) return false;

    const changes = { amountCents, date, category, note };
    if (!movement) {
      await recordMovement(db, { kind: newKind, ...changes });
      return true;
    }
    const preview = await previewChange(db, movement.id, changes);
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
      <DateField
        label="Date"
        value={date}
        onChange={setDate}
        maximumDate={new Date()}
        error={errors.date && 'The date cannot be in the future.'}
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
