import { router } from 'expo-router';
import { use, useEffect, useState } from 'react';
import { AppState, Switch, View } from 'react-native';

import type { ThemeChoice } from '@/domain/types';

import { useAppLock } from '../lock/AppLock';
import { hasPhoneUnlock, UNLOCK_PROBLEMS } from '../lock/phoneUnlock';
import { StartDate } from '../shared/startDate';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { AppText } from '../ui/AppText';
import { Card, IconTile, Note, SectionTitle } from '../ui/Card';
import { notify } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { Row } from '../ui/Row';
import { ScrollScreen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { themed, useColors, useThemeChoice } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';

/** The app lock (R25), the theme, and what I had at the start (R18). */
export function SettingsScreen() {
  const available = usePhoneUnlock();
  if (available === null) return null;
  return (
    <ScrollScreen>
      <Security available={available} />
      <Appearance />
      <YourData />
    </ScrollScreen>
  );
}

function Security({ available }: { available: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const { enabled, change } = useAppLock();
  const [problem, setProblem] = useState<string | null>(null);
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function save(on: boolean): Promise<boolean> {
    setProblem(null);
    const answer = await change(on);
    setProblem(UNLOCK_PROBLEMS[answer] ?? null);
    if (answer === 'passed') {
      haptics.saved();
      showToast(on ? 'The app lock is on.' : 'The app lock is off.');
    }
    return false;
  }

  return (
    <>
      <SectionTitle title="Security" />
      <Card>
        <View style={styles.lock}>
          <IconTile icon="lock" tint="savings" />
          <AppText variant="strong" style={styles.grow}>
            Lock the app
          </AppText>
          <Switch
            accessibilityLabel="Lock the app"
            value={enabled && available}
            disabled={busy || !available}
            trackColor={{ true: colors.primary, false: colors.fieldLine }}
            thumbColor={colors.card}
            ios_backgroundColor={colors.fieldLine}
            onValueChange={(on) => run(() => save(on))}
          />
        </View>
        <AppText color="textMuted">
          {available
            ? 'It asks for your fingerprint, or the unlock of your phone, when you open the app and when you come back after more than a minute.'
            : 'Set up a screen lock on your phone to use this.'}
        </AppText>
      </Card>
      {problem ? <Note tint="danger" title={problem} /> : null}
    </>
  );
}

const THEMES: readonly ThemeChoice[] = ['auto', 'light', 'dark'];
const THEME_LABELS: Record<ThemeChoice, string> = {
  auto: 'Like my phone',
  light: 'Light',
  dark: 'Dark',
};

function Appearance() {
  const { choice, choose } = useThemeChoice();
  const save = (theme: ThemeChoice) =>
    void choose(theme).catch(() =>
      notify('The theme was not saved', 'Nothing has changed. Try again.'),
    );
  return (
    <>
      <SectionTitle title="Appearance" />
      <Segmented
        label="Theme"
        options={THEMES}
        labels={THEME_LABELS}
        selected={choice}
        onSelect={save}
      />
    </>
  );
}

function YourData() {
  const styles = useStyles();
  const startDate = use(StartDate);
  return (
    <>
      <SectionTitle title="Your data" />
      <Card rows>
        <Row
          icon="wallet"
          tint="income"
          title="Opening balances"
          details={[startDate && `What you had on ${formatDate(startDate)}`]}
          onPress={() => router.navigate('/opening')}
        />
      </Card>
      <AppText color="textMuted" style={styles.note}>
        Everything you record is saved on this phone.
      </AppText>
    </>
  );
}

/** Asks the phone again when I come back, for example from its own settings. */
function usePhoneUnlock(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const check = () => void hasPhoneUnlock().then((has) => active && setAvailable(has));
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return available;
}

const useStyles = themed(() => ({
  lock: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  note: { paddingHorizontal: 4 },
}));
