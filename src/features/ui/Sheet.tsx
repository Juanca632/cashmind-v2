import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { IconButton } from './Button';
import { confirm } from './Dialog';
import { MOTION, useOpening } from './motion';
import { useSheetGuard } from './sheetGuard';
import { FIXED, RADIUS } from './theme';
import { themed } from './ThemeProvider';

/** The options of a route that opens as a sheet (`src/app/_layout.tsx`). */
export const SHEET_OPTIONS = {
  presentation: 'transparentModal',
  // The sheet moves by itself, and the background only darkens.
  animation: 'none',
  headerShown: false,
  gestureEnabled: false,
  contentStyle: { backgroundColor: 'transparent' },
} as const;

/** Back to the screen that opened the sheet; to the first one if there is none. */
export const closeSheet = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * A form that comes up from the bottom, over the screen that opened it. However it closes (saved,
 * the button, the background or the phone's back button), it goes down first. If something is
 * written and not saved, it asks.
 */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const guard = useSheetGuard();
  const { progress, close } = useOpening(MOTION.sheetIn, MOTION.sheetOut);
  const [phase, setPhase] = useState<'open' | 'closing' | 'closed'>('open');

  // Two quick taps arrive before the next render.
  const closing = useRef(false);

  usePreventRemove(phase !== 'closed', async ({ repeat }) => {
    if (closing.current || guard?.isBusy()) return;
    closing.current = true;
    setPhase('closing');
    if (guard?.isDirty()) {
      const accepted = await confirm({
        title: 'Leave without saving?',
        message: 'What you wrote is lost.',
        action: 'Leave',
        dismiss: 'Keep editing',
        destructive: true,
      });
      if (!accepted) {
        closing.current = false;
        return setPhase('open');
      }
    }
    close(() => {
      setPhase('closed');
      repeat();
    });
  });

  const scrim = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const moving = useAnimatedStyle(() => ({
    transform: [{ translateY: height * (1 - progress.get()) }],
  }));

  return (
    <KeyboardAvoidingView
      behavior="padding"
      // On its way down, nothing in it can be pressed.
      pointerEvents={phase === 'open' ? 'auto' : 'none'}
      style={styles.screen}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
        {/* Screen readers use the button. */}
        <Pressable accessible={false} style={styles.outside} onPress={closeSheet} />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[styles.sheet, { marginTop: insets.top + 12 }, moving]}
      >
        <View style={styles.header}>
          <AppText variant="heading" accessibilityRole="header" style={styles.title}>
            {title}
          </AppText>
          <IconButton icon="close" accessibilityLabel="Close" onPress={closeSheet} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: FIXED.scrim },
  outside: { flex: 1 },
  sheet: {
    flexShrink: 1,
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  title: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 16, paddingTop: 12, paddingHorizontal: 16 },
}));
