import type { ReactNode } from 'react';
import { BackHandler, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { colors } from '../colors';
import { PrimaryButton } from '../shared/formControls';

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
      <View testID="lock-cover" style={styles.cover}>
        {locked ? (
          <>
            <Text accessibilityRole="header" style={styles.name}>
              CashMind
            </Text>
            {problem ? (
              <Text accessibilityRole="alert" style={styles.problem}>
                {problem}
              </Text>
            ) : null}
            <PrimaryButton title="Unlock" onPress={onUnlock} />
          </>
        ) : null}
      </View>
    </AboveEverything>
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
      <View testID="lock-cover-behind" style={[StyleSheet.absoluteFill, styles.behind]} />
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
  behind: { backgroundColor: colors.background },
  cover: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
    padding: 24,
    backgroundColor: colors.background,
  },
  name: { fontSize: 32, fontWeight: 'bold', textAlign: 'center', color: colors.text },
  problem: { fontSize: 16, textAlign: 'center', color: colors.danger },
});
