import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';
import { Platform } from 'react-native';

/** It follows the phone's own setting. The screen already says what happened, so it may fail. */
function play(type: AndroidHaptics) {
  if (Platform.OS === 'android') performAndroidHapticsAsync(type).catch(() => {});
}

export const haptics = {
  saved: () => play(AndroidHaptics.Confirm),
  deleted: () => play(AndroidHaptics.Long_Press),
  chosen: () => play(AndroidHaptics.Clock_Tick),
};
