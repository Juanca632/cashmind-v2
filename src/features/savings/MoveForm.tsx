import { useState } from 'react';
import { View } from 'react-native';

import { useDb } from '@/data/useDb';
import { centsToInput, formatEuros, parseEuros } from '@/domain/money';
import { validateMovement, type MovementErrors } from '@/domain/movementRules';
import { moveDraft, moveResult, quickMoves, type MoveDirection } from '@/domain/savings';
import type { Movement, MovementDraft, Pocket } from '@/domain/types';

import {
  editMovement,
  findProblem,
  previewChange,
  removeMovement,
} from '../movements/movementUseCases';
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
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import { confirm, notify } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Icon } from '../ui/Icon';
import { themed, useColors } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';
import { problemText } from './problemText';
import { QuickAmounts } from './QuickAmounts';
import { recordMove, type MoveFormData } from './savingsUseCases';

interface Props {
  pocket: Pocket;
  direction: MoveDirection;
  /** The money that there is, to show what a new move will do. */
  data?: MoveFormData;
  /** The move to edit; without it, the form records a new one. */
  movement?: Movement;
  /** Called after saving or deleting. */
  onDone: () => void;
}

/** R11: moves money into a savings pocket, or takes it out. The pocket and direction are fixed. */
export function MoveForm({ pocket, direction, data, movement, onDone }: Props) {
  const db = useDb();
  const styles = useStyles();
  const { busy, run } = useFormAction(onDone);
  const firstDate = useFirstDate();

  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [date, setDate] = useState(movement?.date ?? today());
  const [note, setNote] = useState(movement?.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});
  /** Why the money cannot be moved. */
  const [problem, setProblem] = useState<string | null>(null);

  const names = new Map([[pocket.id, pocket.name]]);
  const typedCents = parseEuros(amount);
  const title = direction === 'in' ? `Move to ${pocket.name}` : `Take out of ${pocket.name}`;

  function changeAmount(text: string) {
    setAmount(text);
    setErrors(without(errors, 'amount'));
    setProblem(null);
  }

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
      const moved = `${formatEuros(amountCents)} ${direction === 'in' ? 'moved to' : 'taken out of'} ${pocket.name}.`;
      const held = data && formatEuros(moveResult(pocket.id, draft, data.now).pocketCents);
      haptics.saved();
      showToast(held ? `${moved} It has ${held} now.` : moved);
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
    haptics.saved();
    showToast('Move saved.');
    return true;
  }

  async function remove(id: number): Promise<boolean> {
    const preview = await previewChange(db, id, null);
    if (preview.problem) {
      notify('This move cannot be deleted', problemText(preview.problem, null, names));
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
    haptics.deleted();
    showToast('Move deleted.');
    return true;
  }

  return (
    <FormScreen title={title}>
      <TextField
        label="Amount (€)"
        accessibilityLabel="Amount"
        large
        value={amount}
        onChangeText={changeAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        autoFocus={!movement}
        error={
          errors.amount
            ? 'Enter an amount above 0, with at most 2 decimals.'
            : (problem ?? undefined)
        }
      />
      {data ? (
        <>
          <AppText variant="label" color="textMuted" style={styles.available}>
            {direction === 'in'
              ? `Free balance: ${formatEuros(data.freeCents)}`
              : `In ${pocket.name}: ${formatEuros(data.balanceCents)}`}
          </AppText>
          <QuickAmounts
            moves={quickMoves(pocket.id, direction, today(), data.now)}
            selectedCents={typedCents}
            onSelect={(cents) => changeAmount(centsToInput(cents))}
          />
          <After
            data={data}
            draft={moveDraft(pocket.id, direction, {
              amountCents: typedCents ?? 0,
              date,
              note: null,
            })}
          />
        </>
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
      <PrimaryButton
        title={movement ? 'Save' : buttonText(direction, typedCents)}
        disabled={busy}
        onPress={() => run(save)}
      />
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

function buttonText(direction: MoveDirection, amountCents: number | null): string {
  const action = direction === 'in' ? 'Move' : 'Take out';
  return `${action} ${amountCents === null ? 'money' : formatEuros(amountCents)}`;
}

/** What there will be in both places. It changes while I write. */
function After({ data, draft }: { data: MoveFormData; draft: MovementDraft }) {
  const styles = useStyles();
  const colors = useColors();
  const { pocket, now } = data;
  const { freeCents, pocketCents, reachesGoal } = moveResult(pocket.id, draft, now);
  return (
    <>
      <Card>
        <AfterRow title="Free balance after" amountCents={freeCents} />
        <AfterRow title={`${pocket.name} after`} amountCents={pocketCents} />
      </Card>
      {reachesGoal ? (
        <View accessibilityLiveRegion="polite" style={styles.goal}>
          <Icon name="check" size={18} color={colors.savings} />
          <AppText variant="label" color="savings" style={styles.goalText}>
            With this you reach your goal for this cycle.
          </AppText>
        </View>
      ) : null}
    </>
  );
}

function AfterRow({ title, amountCents }: { title: string; amountCents: number }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <AppText style={styles.rowTitle}>{title}</AppText>
      <AppText variant="amount" color={amountCents < 0 ? 'danger' : 'text'}>
        {formatEuros(amountCents)}
      </AppText>
    </View>
  );
}

const useStyles = themed(() => ({
  available: { textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  rowTitle: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', minWidth: '50%' },
  goal: { flexDirection: 'row', gap: 8 },
  goalText: { flexShrink: 1 },
}));
