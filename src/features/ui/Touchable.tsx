import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { MOTION } from './motion';
import { useReducedMotion } from './reducedMotion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
}

/** Something to press that shrinks a little under the finger. Rows of a list use `Row` instead. */
export function Touchable({ style, disabled, ...pressable }: Props) {
  const still = useReducedMotion();
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const to = (value: number) => () => {
    if (!still) scale.set(withTiming(value, { duration: MOTION.press }));
  };
  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={to(0.97)}
      onPressOut={to(1)}
      style={[style, disabled && { opacity: 0.5 }, pressed]}
      {...pressable}
    />
  );
}
