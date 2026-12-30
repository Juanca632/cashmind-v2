/* global jest */
// Reanimated starts its native side when it loads, and that fails outside a phone. Expo Router then
// replaces the whole library with an empty one.
jest.mock('react-native-reanimated/src/initializers', () => ({
  initializeReanimatedModule: () => {},
}));
// The screens as with the phone's animations removed: nothing to wait for.
jest.mock('@/features/ui/reducedMotion', () => ({ useReducedMotion: () => true }));
// The fonts are native.
jest.mock('@expo-google-fonts/manrope', () => ({ useFonts: () => [true, null] }));
