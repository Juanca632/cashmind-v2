import type { ErrorBoundaryProps } from 'expo-router';
import { View } from 'react-native';

import { AppText } from './AppText';
import { Button } from './Button';
import { IconTile } from './Card';
import { HideSplash } from './HideSplash';
import { themed } from './ThemeProvider';

/** Shown if the database cannot be opened or a screen fails. */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const styles = useStyles();
  return (
    <View style={styles.screen}>
      <HideSplash />
      <IconTile icon="alert" tint="danger" />
      <AppText variant="title" accessibilityRole="header">
        Something is not working
      </AppText>
      <AppText color="textMuted">
        Your data is still on this phone. Try again. If it keeps failing, close the app and open it
        once more.
      </AppText>
      <AppText variant="detail" color="textMuted" selectable>
        {error.message}
      </AppText>
      <View style={styles.button}>
        <Button title="Try again" onPress={() => void retry()} />
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: colors.background,
  },
  button: { paddingTop: 12 },
}));
