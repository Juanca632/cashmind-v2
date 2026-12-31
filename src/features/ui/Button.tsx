import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { FIXED, RADIUS, TOUCH } from './theme';
import { themed, useColors } from './ThemeProvider';
import { Touchable } from './Touchable';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  /** `primary`: the main action, once per screen. `danger`: the one that accepts a loss. */
  kind?: 'primary' | 'secondary' | 'quiet' | 'destructive' | 'danger';
  /** Read by screen readers instead of the title. */
  accessibilityLabel?: string;
}

export function Button({ title, kind = 'primary', ...pressable }: ButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const color = {
    primary: colors.onPrimary,
    secondary: colors.primary,
    quiet: colors.primary,
    destructive: colors.danger,
    danger: FIXED.onHero,
  }[kind];
  return (
    <Touchable style={[styles.button, styles[kind]]} {...pressable}>
      <AppText variant="amount" style={[styles.text, { color }]}>
        {title}
      </AppText>
    </Touchable>
  );
}

/** A short action next to a title. */
export function LinkButton({ title, ...pressable }: Omit<ButtonProps, 'kind'>) {
  const styles = useStyles();
  return (
    <Touchable style={styles.link} {...pressable}>
      <AppText variant="label" color="primary">
        {title}
      </AppText>
    </Touchable>
  );
}

interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
}

export function IconButton({ icon, ...pressable }: IconButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Touchable style={styles.icon} {...pressable}>
      <Icon name={icon} color={colors.text} />
    </Touchable>
  );
}

/** Buttons side by side. With large text, one goes below the other. */
export function ButtonPair({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.pair}>
      {Children.map(children, (button) => (
        <View style={styles.half}>{button}</View>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 26,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.track },
  quiet: {},
  destructive: {},
  danger: { backgroundColor: FIXED.dangerFill },
  text: { textAlign: 'center' },
  link: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 4 },
  icon: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
    backgroundColor: colors.card,
  },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexBasis: '40%' },
}));
