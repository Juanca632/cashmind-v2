import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../colors';
import { MAX_TEXT_SCALE } from '../shared/textScale';

/** In the header of the first screen. */
export function SettingsButton() {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.button}
      onPress={() => router.navigate('/settings')}
    >
      <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.text}>
        Settings
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  text: { fontSize: 16, fontWeight: '600', color: colors.primary },
});
