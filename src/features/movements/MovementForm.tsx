import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';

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

import { problemText } from '../savings/problemText';
import {
  DateField,
  DestructiveButton,
  FormScreen,
  NotSaved,
  Options,
  PrimaryButton,
  TextField,
} from '../shared/formControls';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../shared/labels';
import { effectText } from '../shared/preview';
import { today, toLocalDate } from '../shared/today';
import { dateErrorText, useFirstDate } from '../shared/startDate';
import { useFormAction } from '../shared/useFormAction';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { Note } from '../ui/Card';
import { confirm, notify } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Segmented } from '../ui/Segmented';
import { useMarkDirty } from '../ui/sheetGuard';
import { showToast } from '../ui/Toast';
import { KIND_LABELS } from './labels';
import {
  editMovement,
  findProblem,
  newDraft,
  previewChange,
  recordMovement,
  removeMovement,
} from './movementUseCases';
import { savedText } from './savedText';

interface Props {
  /** The movement to edit; without it, the form records a new one. */
  movement?: Movement;
  /** The kind that a new one has at first. */
  startsAs?: RecordableKind;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** The option of "Paid from" that is not a pocket. */
const FREE = 'free';

export function MovementForm({ movement, startsAs = 'expense', onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [newKind, setNewKind] = useState<RecordableKind>(startsAs);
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
  const choosesPocket = kind === 'expense' && paying.length > 0;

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
      haptics.saved();
      if (salaryCoversFixedCosts) {
        showToast(await savedText(db, kind));
      } else {
        // It already says that the salary is saved.
        notify(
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
    haptics.saved();
    showToast(await savedText(db, kind));
    return true;
  }

  async function remove(id: number): Promise<boolean> {
    const preview = await previewChange(db, id, null);
    if (preview.problem) {
      notify('This movement cannot be deleted', problemText(preview.problem, null, names));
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
    haptics.deleted();
    showToast('Movement deleted.');
    return true;
  }

  return (
    <FormScreen title={movement ? 'Edit movement' : 'New movement'}>
      {movement ? (
        <AppText variant="section">{KIND_LABELS[kind]}</AppText>
      ) : (
        <KindChoice
          selected={newKind}
          onSelect={(chosen) => {
            setNewKind(chosen);
            // They were about the fields of the other kind.
            setErrors({});
            setProblem(null);
          }}
        />
      )}
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={(text) => {
          setAmount(text);
          setErrors(without(errors, 'amount'));
          setProblem(null);
        }}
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
          icons={CATEGORY_ICONS}
          selected={pickedCategory}
          onSelect={(chosen) => {
            setPickedCategory(chosen);
            setErrors(without(errors, 'category'));
          }}
          error={errors.category && 'Choose a category.'}
        />
      ) : null}
      {choosesPocket ? (
        <Options
          label="Paid from"
          options={[FREE, ...paying.map(({ id }) => String(id))]}
          labels={{
            [FREE]: 'Free balance',
            ...Object.fromEntries(paying.map(({ id, name }) => [String(id), name])),
          }}
          selected={fromPocketId === null ? FREE : String(fromPocketId)}
          onSelect={(option) => {
            setFromPocketId(option === FREE ? null : Number(option));
            setProblem(null);
          }}
          error={problem ?? undefined}
        />
      ) : null}
      <DateField
        label="Date"
        value={date}
        onChange={(chosen) => {
          setDate(chosen);
          setErrors(without(errors, 'date'));
          setProblem(null);
        }}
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
      {problem && !choosesPocket ? (
        <Note tint="danger" title="It was not saved">
          {problem}
        </Note>
      ) : null}
      {Object.keys(errors).length > 0 || (problem && choosesPocket) ? <NotSaved /> : null}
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

interface KindChoiceProps {
  selected: RecordableKind;
  onSelect: (kind: RecordableKind) => void;
}

function KindChoice({ selected, onSelect }: KindChoiceProps) {
  const markDirty = useMarkDirty();
  const { width, fontScale } = useWindowDimensions();
  const choice = { label: 'Type', options: RECORDABLE_KINDS, labels: KIND_LABELS, selected };
  // The four names do not fit in one line on a small phone or with large text.
  if (width < 360 * fontScale) return <Options {...choice} onSelect={onSelect} />;
  return (
    <Segmented
      {...choice}
      onSelect={(kind) => {
        markDirty();
        onSelect(kind);
      }}
    />
  );
}
