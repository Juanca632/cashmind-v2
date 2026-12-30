/** A short message at the bottom that says what has just happened. It goes away by itself. */
import { use, useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Keyboard, Platform } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { Covered } from './covered';
import { Icon } from './Icon';
import { MOTION, useOpening } from './motion';
import { TAB_BAR_HEIGHT } from './TabBar';
import { themed, useColors } from './ThemeProvider';

interface Message {
  id: number;
  text: string;
}

const SHOWN_MS = 3_500;

let current: Message | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function update(next: Message | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function showToast(text: string) {
  // It would cover the message.
  Keyboard.dismiss();
  update({ id: ++lastId, text });
}

/** Once, at the root of the app. */
export function ToastHost() {
  const message = useSyncExternalStore(subscribe, () => current);
  // The tests close the app with a message open.
  useEffect(() => () => update(null), []);
  // R25: under the lock it is not read aloud either. It shows when I unlock.
  const covered = use(Covered);
  return message && !covered ? <Toast key={message.id} {...message} /> : null;
}

function Toast({ id, text }: Message) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { progress, close } = useOpening(MOTION.toastIn, MOTION.toastOut);
  const [closeOnce] = useState(() => close);
  const moving = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: 16 * (1 - progress.get()) }],
  }));

  // Android reads it by itself: it is a live region.
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);

  useEffect(() => {
    const timer = setTimeout(() => closeOnce(() => current?.id === id && update(null)), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [closeOnce, id]);

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[styles.toast, { bottom: insets.bottom + TAB_BAR_HEIGHT + 12 }, moving]}
    >
      <Icon name="check" color={colors.onToast} />
      <AppText variant="label" color="onToast" style={styles.text}>
        {text}
      </AppText>
    </Animated.View>
  );
}

const useStyles = themed((colors) => ({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: colors.toast,
  },
  text: { flex: 1 },
}));
