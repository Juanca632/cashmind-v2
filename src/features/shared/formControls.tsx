/** The pieces that every form is made of. */
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IsoDate } from '@/domain/types';

import { AppText } from '../ui/AppText';
import { BIG_TEXT_SCALE, TEXT_SCALE } from './textScale';
import { Button, LinkButton, type ButtonProps } from '../ui/Button';
import { haptics } from '../ui/haptics';
import { Icon, type IconName } from '../ui/Icon';
import { MOTION } from '../ui/motion';
import { Sheet } from '../ui/Sheet';
import { useMarkDirty } from '../ui/sheetGuard';
import { FONT, RADIUS, SPACE } from '../ui/theme';
import { themed, useColors, useIsDark } from '../ui/ThemeProvider';
import { Touchable } from '../ui/Touchable';
import { formatDate, toIsoDate, toLocalDate } from './today';
import { useReducedMotion } from '../ui/reducedMotion';

interface FormScreenProps {
  /** With a title, the form opens in a sheet (its route needs `SHEET_OPTIONS`). */
  title?: string;
  children: ReactNode;
}

/** A form that scrolls and is not covered by the keyboard. */
export function FormScreen({ title, children }: FormScreenProps) {
  return title ? <Sheet title={title}>{children}</Sheet> : <PlainForm>{children}</PlainForm>;
}

function PlainForm({ children }: { children: ReactNode }) {
  const styles = useStyles();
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
  /** The main amount of a form: big and centred, with the € next to it. */
  large?: boolean;
}

export function TextField({ label, error, large, onChangeText, ...input }: TextFieldProps) {
  const styles = useStyles();
  const colors = useColors();
  const markDirty = useMarkDirty();
  const [focused, setFocused] = useState(false);
  const change = (text: string) => {
    markDirty();
    onChangeText?.(text);
  };
  return (
    <Shaken error={error} style={[styles.field, large && styles.largeField]}>
      <AppText variant="label" color={large ? 'textMuted' : 'text'}>
        {label}
      </AppText>
      <TextInput
        // A new amount replaces the old one, instead of mixing with it.
        selectTextOnFocus={large}
        maxFontSizeMultiplier={large ? BIG_TEXT_SCALE : TEXT_SCALE}
        accessibilityLabel={label}
        style={[
          large ? styles.large : styles.input,
          focused && styles.focused,
          input.editable === false && styles.locked,
          error && styles.wrong,
        ]}
        placeholderTextColor={large ? colors.fieldLine : colors.textMuted}
        selectionColor={colors.primary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={change}
        {...input}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Shaken>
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
  const styles = useStyles();
  const colors = useColors();
  const dark = useIsDark();
  const markDirty = useMarkDirty();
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

  function choose(picked: Date) {
    markDirty();
    onChange(toIsoDate(picked));
  }

  function toggle() {
    // iOS marks a day and says nothing if I tap it, so opening the calendar already chooses it.
    // Not for a date that has passed: it is kept until I choose another one. To change it to the
    // marked day on iOS, it has to be removed first.
    if (Platform.OS === 'ios' && !value) choose(initial());
    setPicking((open) => !open);
  }

  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${text}`}
        style={[styles.input, styles.date, picking && styles.focused, error && styles.wrong]}
        onPress={toggle}
      >
        <Icon name="calendar" size={18} color={colors.textMuted} />
        <AppText variant="strong" color={value ? 'text' : 'textMuted'}>
          {text}
        </AppText>
      </Pressable>
      {onClear && value ? (
        <LinkButton
          title="Remove date"
          onPress={() => {
            markDirty();
            setPicking(false);
            onClear();
          }}
        />
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {picking ? (
        <DateTimePicker
          mode="date"
          presentation="dialog"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          themeVariant={dark ? 'dark' : 'light'}
          value={selected ? toLocalDate(selected) : initial()}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_event, picked) => {
            setPicking(false);
            choose(picked);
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
  /** With icons, the options are tiles, four in a row. */
  icons?: Record<T, IconName>;
}

/** A group of buttons where only one can be selected. */
export function Options<T extends string>({
  label,
  options,
  labels,
  selected,
  onSelect,
  error,
  icons,
}: OptionsProps<T>) {
  // With large text, two in a row: the names do not fit in four.
  const large = useWindowDimensions().fontScale > 1.15;
  const styles = useStyles();
  const colors = useColors();
  const markDirty = useMarkDirty();
  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {options.map((option) => {
          const checked = option === selected;
          return (
            <Touchable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              style={[
                styles.option,
                icons ? styles.tile : styles.pill,
                icons && large && styles.wideTile,
                checked && styles.optionChecked,
              ]}
              onPress={() => {
                // The keyboard of the amount covers what is below.
                Keyboard.dismiss();
                if (!checked) {
                  haptics.chosen();
                  markDirty();
                }
                onSelect(option);
              }}
            >
              {icons ? (
                <Icon name={icons[option]} color={checked ? colors.onPrimary : colors.text} />
              ) : null}
              <AppText
                variant="label"
                color={checked ? 'onPrimary' : 'text'}
                style={icons && styles.tileText}
              >
                {labels[option]}
              </AppText>
            </Touchable>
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
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.error}>
      <Icon name="alert" size={18} color={colors.danger} />
      <AppText
        variant="label"
        color="danger"
        accessibilityLiveRegion="polite"
        style={styles.errorText}
      >
        {children}
      </AppText>
    </View>
  );
}

/** A field that shakes once when an error appears in it. */
function Shaken({
  error,
  style,
  children,
}: {
  error?: string;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const x = useSharedValue(0);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  useEffect(() => {
    if (!error || still) return;
    const step = { duration: MOTION.shake / 4 };
    x.set(
      withSequence(
        withTiming(-6, step),
        withTiming(6, step),
        withTiming(-3, step),
        withTiming(0, step),
      ),
    );
  }, [error, still, x]);
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

type FormButtonProps = Omit<ButtonProps, 'kind'>;

export const PrimaryButton = (props: FormButtonProps) => <Button kind="primary" {...props} />;
export const SecondaryButton = (props: FormButtonProps) => <Button kind="secondary" {...props} />;
export const DestructiveButton = (props: FormButtonProps) => (
  <Button kind="destructive" {...props} />
);

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, paddingTop: 8, paddingHorizontal: SPACE.screen },
  field: { gap: 6 },
  largeField: { alignItems: 'center' },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    borderRadius: RADIUS.field,
    fontFamily: FONT.semiBold,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.card,
  },
  large: {
    minWidth: 140,
    maxWidth: '100%',
    paddingVertical: 4,
    borderBottomWidth: 2,
    borderColor: colors.fieldLine,
    fontFamily: FONT.bold,
    fontSize: 48,
    textAlign: 'center',
    color: colors.text,
  },
  focused: { borderColor: colors.primary },
  wrong: { borderColor: colors.danger },
  locked: { color: colors.textMuted, backgroundColor: colors.background },
  date: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22 },
  tile: {
    minHeight: 68,
    minWidth: 78,
    flexGrow: 1,
    flexBasis: '22%',
    gap: 5,
    paddingHorizontal: 2,
    paddingVertical: 8,
    borderRadius: RADIUS.field,
  },
  wideTile: { flexBasis: '45%' },
  tileText: { fontSize: 12, lineHeight: 16 },
  optionChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  error: { flexDirection: 'row', gap: 6 },
  errorText: { flexShrink: 1 },
}));
