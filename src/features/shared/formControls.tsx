/** The pieces that every form is made of. */
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IsoDate } from '@/domain/types';

import { colors } from '../colors';
import { formatDate, toIsoDate, toLocalDate } from './today';

/** A form that scrolls and is not covered by the keyboard. */
export function FormScreen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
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
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface TextFieldProps extends TextInputProps {
  label: string;
  /** Read by screen readers; the label by default. */
  accessibilityLabel?: string;
  error?: string;
  /** Bigger text, for the main amount. */
  large?: boolean;
}

export function TextField({ label, error, large, ...input }: TextFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, large && styles.large, input.editable === false && styles.locked]}
        placeholderTextColor={colors.textMuted}
        {...input}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

interface DateFieldProps {
  label: string;
  /** `null` until a date is chosen. */
  value: IsoDate | null;
  onChange: (date: IsoDate) => void;
  /** For an optional date: shows a button that removes it. */
  onClear?: () => void;
  minimumDate?: Date;
  maximumDate?: Date;
  error?: string;
}

/**
 * Opens Android's date dialog. iOS has none: its calendar opens under the field, and a second tap
 * on the field closes it.
 */
export function DateField({
  label,
  value,
  onChange,
  onClear,
  minimumDate,
  maximumDate,
  error,
}: DateFieldProps) {
  const [picking, setPicking] = useState(false);
  const text = value ? formatDate(value) : 'Choose a date';
  // A date that was right when I chose it can be before the first one that can be chosen now.
  const selected = value && !(minimumDate && toLocalDate(value) < minimumDate) ? value : null;
  /** Where the calendar opens without a date: today, or the closest day that can be chosen. */
  const initial = () => {
    const now = new Date();
    if (maximumDate && now > maximumDate) return maximumDate;
    return minimumDate && now < minimumDate ? minimumDate : now;
  };

  function toggle() {
    // iOS marks a day and says nothing if I tap it, so opening the calendar already chooses it.
    // Not for a date that has passed: it is kept until I choose another one. To change it to the
    // marked day on iOS, it has to be removed first.
    if (Platform.OS === 'ios' && !value) onChange(toIsoDate(initial()));
    setPicking((open) => !open);
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${text}`}
        style={styles.input}
        onPress={toggle}
      >
        <Text style={[styles.inputText, !value && styles.placeholder]}>{text}</Text>
      </Pressable>
      {onClear && value ? (
        <Pressable
          accessibilityRole="button"
          style={styles.clear}
          onPress={() => {
            setPicking(false);
            onClear();
          }}
        >
          <Text style={styles.clearText}>Remove date</Text>
        </Pressable>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {picking ? (
        <DateTimePicker
          mode="date"
          presentation="dialog"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          themeVariant="light"
          value={selected ? toLocalDate(selected) : initial()}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_event, picked) => {
            setPicking(false);
            onChange(toIsoDate(picked));
          }}
          onDismiss={() => setPicking(false)}
        />
      ) : null}
    </View>
  );
}

interface OptionsProps<T extends string> {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T | null;
  onSelect: (option: T) => void;
  error?: string;
}

/** A group of buttons where only one can be selected. */
export function Options<T extends string>({
  label,
  options,
  labels,
  selected,
  onSelect,
  error,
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
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

/** Next to the button of a long form, where the errors of the first fields cannot be seen. */
export function NotSaved() {
  return <ErrorText>Not saved: check the fields marked in red.</ErrorText>;
}

function ErrorText({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {children}
    </Text>
  );
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}

export function PrimaryButton({ title, onPress, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[styles.button, styles.primary, disabled && styles.disabled]}
      onPress={onPress}
    >
      <Text style={styles.primaryText}>{title}</Text>
    </Pressable>
  );
}

export function SecondaryButton({ title, onPress, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[styles.button, styles.secondary, disabled && styles.disabled]}
      onPress={onPress}
    >
      <Text style={styles.secondaryText}>{title}</Text>
    </Pressable>
  );
}

export function DestructiveButton({ title, onPress, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[styles.button, disabled && styles.disabled]}
      onPress={onPress}
    >
      <Text style={styles.destructiveText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 20 },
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
  clear: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  clearText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  placeholder: { color: colors.textMuted },
  locked: { color: colors.textMuted, backgroundColor: colors.surface },
  large: { fontSize: 28, fontWeight: '600' },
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
  error: { fontSize: 14, color: colors.danger },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  primary: { backgroundColor: colors.primary },
  primaryText: { fontSize: 18, fontWeight: '600', textAlign: 'center', color: colors.onPrimary },
  secondary: { borderWidth: 1, borderColor: colors.primary },
  secondaryText: { fontSize: 16, fontWeight: '600', textAlign: 'center', color: colors.primary },
  destructiveText: { fontSize: 16, fontWeight: '600', textAlign: 'center', color: colors.danger },
  disabled: { opacity: 0.5 },
});
