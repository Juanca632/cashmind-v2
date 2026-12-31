import { Text, type TextProps } from 'react-native';

import { BIG_TEXT_SCALE, TEXT_SCALE } from '../shared/textScale';
import { FONT, type Colors } from './theme';
import { useColors } from './ThemeProvider';

const VARIANTS = {
  /** The one big number of a screen. */
  figure: { fontFamily: FONT.bold, fontSize: 44, lineHeight: 52, letterSpacing: -1 },
  title: { fontFamily: FONT.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  /** The title of a sheet, a question or an empty screen. */
  heading: { fontFamily: FONT.bold, fontSize: 20, lineHeight: 27 },
  /** The title of a block. */
  section: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 22 },
  /** Rows and buttons. */
  strong: { fontFamily: FONT.semiBold, fontSize: 16, lineHeight: 22 },
  amount: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: FONT.medium, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: FONT.semiBold, fontSize: 14, lineHeight: 20 },
  detail: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 18 },
} as const;

/** These are already big: with the phone's largest text, they would leave no room for the rest. */
const LIMITED: readonly Variant[] = ['figure', 'title', 'heading'];

type Variant = keyof typeof VARIANTS;

export interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: keyof Colors;
}

/** Every text of the app: the font, the sizes and the colors of the design. */
export function AppText({ variant = 'body', color = 'text', style, ...text }: AppTextProps) {
  const colors = useColors();
  return (
    <Text
      maxFontSizeMultiplier={LIMITED.includes(variant) ? BIG_TEXT_SCALE : TEXT_SCALE}
      style={[VARIANTS[variant], { color: colors[color] }, style]}
      {...text}
    />
  );
}
