import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { BackHandler, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '../ui/AppText';
import { HideSplash } from '../ui/HideSplash';
import { Icon } from '../ui/Icon';
import { FIXED, LIGHT, RADIUS } from '../ui/theme';
import { Touchable } from '../ui/Touchable';

interface LockCoverProps {
  /** `false` while I am away: only an empty cover. */
  locked: boolean;
  /** Why the last try failed. */
  problem: string | null;
  onUnlock: () => void;
}

/** R25: what is seen instead of my money. */
export function LockCover({ locked, problem, onUnlock }: LockCoverProps) {
  return (
    <AboveEverything>
      {/* The green is the same in both themes. */}
      <StatusBar style="light" />
      <HideSplash />
      <View testID="lock-cover" style={[styles.green, styles.cover]}>
        {locked ? <Locked problem={problem} onUnlock={onUnlock} /> : null}
      </View>
    </AboveEverything>
  );
}

function Locked({ problem, onUnlock }: Omit<LockCoverProps, 'locked'>) {
  const insets = useSafeAreaInsets();
  return (
    // With large text, the button can always be reached.
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.middle}>
        <Logo />
        <AppText variant="title" accessibilityRole="header" style={styles.name}>
          CashMind
        </AppText>
        <AppText style={styles.detail}>Your money is locked</AppText>
      </View>
      {problem ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.problem}>
          <Icon name="alert" color={FIXED.onHero} />
          <AppText variant="strong" style={styles.problemText}>
            {problem}
          </AppText>
        </View>
      ) : null}
      <Touchable style={styles.button} onPress={onUnlock}>
        <AppText variant="amount" style={styles.buttonText}>
          Unlock
        </AppText>
      </Touchable>
    </ScrollView>
  );
}

/** The "C" of the icon. Decoration: the name is under it. */
function Logo() {
  return (
    <Svg
      width={112}
      height={112}
      viewBox="212 212 600 600"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M703.5 351.3A250 250 0 1 0 703.5 672.7"
        fill="none"
        stroke={FIXED.onHero}
        strokeWidth={104}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Also above the forms and the dialogs that were open. */
function AboveEverything({ children }: { children: ReactNode }) {
  // A `Modal` cannot open on iOS while a form is open.
  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{children}</FullWindowOverlay>
    );
  }
  return (
    <>
      {/* React Native draws nothing while Android has the app paused, so the cover that I asked for
          when I left arrives when I come back. A view is there from the first frame; the window
          above the dialogs, one or two frames later. */}
      <View testID="lock-cover-behind" style={[StyleSheet.absoluteFill, styles.green]} />
      <Modal
        statusBarTranslucent
        navigationBarTranslucent
        // The back button leaves the app: it never shows what is behind.
        onRequestClose={() => BackHandler.exitApp()}
      >
        {children}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // The plain color is there even if the gradient cannot be drawn.
  green: { backgroundColor: LIGHT.primary, backgroundImage: FIXED.hero },
  cover: { flex: 1 },
  content: { flexGrow: 1, gap: 24, paddingHorizontal: 24 },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  name: { textAlign: 'center', color: FIXED.onHero },
  detail: { textAlign: 'center', color: FIXED.onHeroMuted },
  problem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  problemText: { flexShrink: 1, color: FIXED.onHero },
  button: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
    backgroundColor: FIXED.onHero,
  },
  buttonText: { textAlign: 'center', color: LIGHT.primary },
});
