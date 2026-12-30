import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from './AppText';
import { LinkButton } from './Button';
import { Icon, type IconName } from './Icon';
import { RADIUS, type Tint } from './theme';
import { themed, useColors } from './ThemeProvider';

/** `rows`: the rows bring their own side margin, so that their highlight reaches the edges. */
export function Card({
  children,
  rows,
  style,
}: {
  children: ReactNode;
  rows?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return <View style={[styles.card, rows ? styles.rows : styles.padded, style]}>{children}</View>;
}

interface SectionTitleProps {
  title: string;
  /** A short action at the other end. */
  action?: { title: string; onPress: () => void; accessibilityLabel?: string };
}

export function SectionTitle({ title, action }: SectionTitleProps) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="section" accessibilityRole="header" style={styles.grow}>
        {title}
      </AppText>
      {action ? <LinkButton {...action} /> : null}
    </View>
  );
}

/** The colored square with an icon that starts a row. */
export function IconTile({ icon, tint }: { icon: IconName; tint: Tint }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.tile, { backgroundColor: colors[`${tint}Tint`] }]}>
      <Icon name={icon} color={colors[tint]} />
    </View>
  );
}

interface NoteProps {
  /** `budget` for a warning, `danger` for something that went wrong. */
  tint: Tint;
  /** What happened. */
  title: string;
  /** What to do next. */
  children?: ReactNode;
  action?: { title: string; onPress: () => void };
}

/** A message inside a screen. It is read aloud when it appears. */
export function Note({ tint, title, children, action }: NoteProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.note, { backgroundColor: colors[`${tint}Tint`] }]}
    >
      <Icon name={tint === 'savings' ? 'check' : 'alert'} color={colors[tint]} size={22} />
      <View style={styles.noteText}>
        <AppText variant="strong" color={tint}>
          {title}
        </AppText>
        {children ? <AppText>{children}</AppText> : null}
        {action ? <LinkButton {...action} /> : null}
      </View>
    </View>
  );
}

interface EmptyProps {
  icon: IconName;
  title: string;
  /** What will show here, or how to begin. */
  detail: string;
  children?: ReactNode;
}

/** What a list says while there is nothing in it. */
export function Empty({ icon, title, detail, children }: EmptyProps) {
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.empty]}>
      <IconTile icon={icon} tint="savings" />
      <AppText variant="heading" style={styles.centred}>
        {title}
      </AppText>
      <AppText color="textMuted" style={styles.centred}>
        {detail}
      </AppText>
      {children}
    </View>
  );
}

/** `share` from 0 to 1. It says nothing to screen readers: the numbers are next to it. */
export function ProgressBar({ share, tint }: { share: number; tint?: Tint }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={[styles.track, tint && { backgroundColor: colors[`${tint}Tint`] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        testID="progress"
        style={[
          styles.fill,
          {
            width: `${share * 100}%`,
            minWidth: share > 0 ? 4 : 0,
            backgroundColor: colors[tint ?? 'primary'],
          },
        ]}
      />
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: { borderRadius: RADIUS.card, backgroundColor: colors.card, overflow: 'hidden' },
  padded: { padding: 16, gap: 10 },
  rows: { paddingVertical: 8 },
  section: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  grow: { flexGrow: 1, flexShrink: 1 },
  tile: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  note: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: RADIUS.card },
  noteText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 24 },
  centred: { textAlign: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
}));
