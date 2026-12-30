import { SplashScreen } from 'expo-router';
import { useEffect } from 'react';

/**
 * Goes in the first thing that can be seen: the app, the lock or an error. Until then the splash
 * stays, instead of an empty screen while the settings are read.
 */
export function HideSplash() {
  useEffect(() => void SplashScreen.hideAsync(), []);
  return null;
}
