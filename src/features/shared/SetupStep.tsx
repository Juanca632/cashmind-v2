import { View } from 'react-native';

import { AppText } from '../ui/AppText';
import { themed } from '../ui/ThemeProvider';

/** Where I am in the setup: my money first, and then my plan. */
export function SetupStep({ step }: { step: 1 | 2 }) {
  const styles = useStyles();
  return (
    <View style={styles.progress}>
      <View
        style={styles.bars}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.bar, styles.done]} />
        <View style={[styles.bar, step === 2 && styles.done]} />
      </View>
      <AppText variant="label" color="textMuted">
        Step {step} of 2
      </AppText>
    </View>
  );
}

const useStyles = themed((colors) => ({
  progress: { gap: 8 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.track },
  done: { backgroundColor: colors.primary },
}));
