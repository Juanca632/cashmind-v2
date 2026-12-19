import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useHeaderHeight, usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { confirm } from './confirm';
import { CATEGORY_LABELS, KIND_LABELS } from './labels';
import {
  editMovement,
  previewChange,
  recordMovement,
  removeMovement,
  type Preview,
} from './movementUseCases';
import { formatDate, today, toIsoDate, toLocalDate } from './today';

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
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [newKind, setNewKind] = useState<RecordableKind>('expense');
  const [amount, setAmount] = useState(movement ? centsToInput(movement.amountCents) : '');
  const [date, setDate] = useState(movement?.date ?? today());
  const [pickedCategory, setPickedCategory] = useState<Category | null>(movement?.category ?? null);
  const [note, setNote] = useState(movement?.note ?? '');
  const [errors, setErrors] = useState<MovementErrors>({});
  const [pickingDate, setPickingDate] = useState(false);
  const [phase, setPhase] = useState<'editing' | 'busy' | 'done'>('editing');
  const busy = phase !== 'editing';
  // State only updates on the next render; the ref also stops a very fast second tap.
  const running = useRef(false);

  // Leaving in the middle of a save would show the list without the change.
  usePreventRemove(phase === 'busy', () => {});
  // Closing waits for the render that allows leaving again.
  useEffect(() => {
    if (phase === 'done') onDone();
  }, [phase, onDone]);

  const kind: MovementKind = movement?.kind ?? newKind;
  const category = needsCategory(kind) ? pickedCategory : null;

  /** Runs one action at a time, and closes the form only if it was completed. */
  async function run(action: () => Promise<boolean>) {
    if (running.current) return;
    running.current = true;
    setPhase('busy');
    let completed = false;
    try {
      completed = await action();
    } catch {
      Alert.alert('Something went wrong', 'Nothing was changed. Please try again.');
    }
    if (!completed) running.current = false;
    setPhase(completed ? 'done' : 'editing');
  }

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
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={styles.screen}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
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

        <View style={styles.field}>
          <Text style={styles.label}>Amount (€)</Text>
          <TextInput
            accessibilityLabel="Amount"
            style={[styles.input, styles.amount]}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            autoFocus={!movement}
          />
          {errors.amount ? (
            <ErrorText>Enter an amount above 0, with at most 2 decimals.</ErrorText>
          ) : null}
        </View>

        {needsCategory(kind) ? (
          <View>
            <Options
              label="Category"
              options={CATEGORIES}
              labels={CATEGORY_LABELS}
              selected={pickedCategory}
              onSelect={setPickedCategory}
            />
            {errors.category ? <ErrorText>Choose a category.</ErrorText> : null}
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Date</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Date, ${formatDate(date)}`}
            style={styles.input}
            onPress={() => setPickingDate(true)}
          >
            <Text style={styles.inputText}>{formatDate(date)}</Text>
          </Pressable>
          {errors.date ? <ErrorText>The date cannot be in the future.</ErrorText> : null}
        </View>
        {pickingDate ? (
          <DateTimePicker
            mode="date"
            presentation="dialog"
            value={toLocalDate(date)}
            maximumDate={new Date()}
            onValueChange={(_event, picked) => {
              setPickingDate(false);
              setDate(toIsoDate(picked));
            }}
            onDismiss={() => setPickingDate(false)}
          />
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Note (optional)</Text>
          <TextInput
            accessibilityLabel="Note"
            style={styles.input}
            value={note}
            onChangeText={setNote}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[styles.button, styles.save, busy && styles.busy]}
          onPress={() => void run(save)}
        >
          <Text style={styles.saveText}>Save</Text>
        </Pressable>
        {movement ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={[styles.button, busy && styles.busy]}
            onPress={() => void run(() => remove(movement.id))}
          >
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface OptionsProps<T extends string> {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T | null;
  onSelect: (option: T) => void;
}

/** A group of buttons where only one can be selected. */
function Options<T extends string>({
  label,
  options,
  labels,
  selected,
  onSelect,
}: OptionsProps<T>) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {options.map((option) => {
          const checked = option === selected;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              style={[styles.option, checked && styles.optionChecked]}
              onPress={() => onSelect(option)}
            >
              <Text style={[styles.optionText, checked && styles.optionTextChecked]}>
                {labels[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ErrorText({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 20 },
  kind: { fontSize: 20, fontWeight: '600', color: colors.text },
  field: { gap: 8 },
  label: { fontSize: 14, color: colors.textMuted },
  input: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    fontSize: 16,
    color: colors.text,
  },
  inputText: { fontSize: 16, color: colors.text },
  amount: { fontSize: 28, fontWeight: '600' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
  },
  optionChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { fontSize: 15, color: colors.text },
  optionTextChecked: { color: colors.onPrimary, fontWeight: '600' },
  error: { marginTop: 4, fontSize: 14, color: colors.danger },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  save: { backgroundColor: colors.primary },
  saveText: { fontSize: 18, fontWeight: '600', color: colors.onPrimary },
  deleteText: { fontSize: 16, fontWeight: '600', color: colors.danger },
  busy: { opacity: 0.5 },
});
