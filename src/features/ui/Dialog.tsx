/** Questions and short notices above everything else. Only one shows at a time. */
import { use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Keyboard, Modal, Platform, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';

import { AppText } from './AppText';
import { Button } from './Button';
import { Covered } from './covered';
import { MOTION, useOpening } from './motion';
import { FIXED } from './theme';
import { themed } from './ThemeProvider';

interface Question {
  title: string;
  message: string;
  /** The button that accepts, e.g. "Delete". */
  action: string;
  /** The button that changes nothing; "Cancel" by default. */
  dismiss?: string;
  destructive?: boolean;
}

interface Open extends Question {
  id: number;
  /** A notice has only one button. */
  notice?: boolean;
  answer: (accepted: boolean) => void;
}

let queue: readonly Open[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

function update(next: readonly Open[]) {
  queue = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function ask(question: Question, notice?: boolean): Promise<boolean> {
  // On iOS it would cover the buttons.
  Keyboard.dismiss();
  return new Promise((resolve) => {
    const id = ++lastId;
    const answer = (accepted: boolean) => {
      update(queue.filter((open) => open.id !== id));
      resolve(accepted);
    };
    update([...queue, { ...question, id, notice, answer }]);
  });
}

/** Resolves to `false` if it is closed in any other way than with its action. */
export const confirm = (question: Question) => ask(question);

/** Something that I must know, and that needs no answer. */
export const notify = (title: string, message: string) =>
  void ask({ title, message, action: 'OK' }, true);

/** Once, at the root of the app. */
export function DialogHost() {
  const [open] = useSyncExternalStore(subscribe, () => queue);
  // The tests close the app with a question open.
  useEffect(() => () => update([]), []);
  const covered = use(Covered);
  return open && !covered ? <Dialog key={open.id} {...open} /> : null;
}

function Dialog({ title, message, action, dismiss = 'Cancel', destructive, notice, answer }: Open) {
  const styles = useStyles();
  const { progress, close } = useOpening(MOTION.dialogIn, MOTION.dialogOut);
  const scrim = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const box = useAnimatedStyle(() => ({ transform: [{ scale: 0.94 + 0.06 * progress.get() }] }));
  const given = useRef<boolean | null>(null);
  const finish = (accepted: boolean) => {
    // A second tap does not change the answer.
    if (given.current !== null) return;
    given.current = accepted;
    close(() => answer(accepted));
  };
  // The app can lock while it is closing. The answer counts.
  const [answerOnce] = useState(() => answer);
  useEffect(
    () => () => {
      if (given.current !== null) answerOnce(given.current);
    },
    [answerOnce],
  );
  return (
    <AboveScreens onBack={() => finish(false)}>
      <Animated.View style={[styles.scrim, scrim]}>
        <Animated.View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.box, box]}
          testID="dialog"
        >
          {/* With large text, the buttons stay in sight. */}
          <ScrollView style={styles.words} contentContainerStyle={styles.wordsInside}>
            <AppText variant="heading" accessibilityRole="header">
              {title}
            </AppText>
            <AppText color="textMuted">{message}</AppText>
          </ScrollView>
          <View style={styles.buttons}>
            <Button
              title={action}
              kind={destructive ? 'danger' : 'primary'}
              onPress={() => finish(true)}
            />
            {notice ? null : <Button title={dismiss} kind="quiet" onPress={() => finish(false)} />}
          </View>
        </Animated.View>
      </Animated.View>
    </AboveScreens>
  );
}

function AboveScreens({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  // A `Modal` cannot open on iOS while a form is open.
  if (Platform.OS === 'ios') return <FullWindowOverlay>{children}</FullWindowOverlay>;
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>
      {children}
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: FIXED.scrim,
  },
  box: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '90%',
    gap: 10,
    padding: 24,
    borderRadius: 28,
    backgroundColor: colors.card,
  },
  words: { flexGrow: 0, flexShrink: 1 },
  wordsInside: { gap: 10 },
  buttons: { gap: 4, paddingTop: 10 },
}));
