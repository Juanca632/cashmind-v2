import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Switch, Text, View } from 'react-native';

import { colors } from '../colors';
import { useAppLock } from '../lock/AppLock';
import { hasPhoneUnlock, UNLOCK_PROBLEMS } from '../lock/phoneUnlock';
import { FormScreen } from '../shared/formControls';
import { useFormAction } from '../shared/useFormAction';

/** R25: only the app lock, for now. */
export function SettingsScreen() {
  const { enabled, change } = useAppLock();
  const available = usePhoneUnlock();
  const [problem, setProblem] = useState<string | null>(null);
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function save(on: boolean): Promise<boolean> {
    setProblem(null);
    setProblem(UNLOCK_PROBLEMS[await change(on)] ?? null);
    return false;
  }

  if (available === null) return null;

  return (
    <FormScreen>
      <View style={styles.row}>
        <Text style={styles.label}>Lock the app</Text>
        <Switch
          accessibilityLabel="Lock the app"
          value={enabled && available}
          disabled={busy || !available}
          trackColor={{ true: colors.primary }}
          onValueChange={(on) => run(() => save(on))}
        />
      </View>
      {problem ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
      <Text style={styles.detail}>
        {available
          ? 'It asks for your fingerprint, or the unlock of your phone, when you open the app and when you come back after more than a minute.'
          : 'Set up a screen lock on your phone to use this.'}
      </Text>
    </FormScreen>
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  label: { flex: 1, fontSize: 18, color: colors.text },
  problem: { fontSize: 16, color: colors.danger },
  detail: { fontSize: 16, color: colors.textMuted },
});
