/** The answer of the first screen: what I can spend, and how fast I am spending it (R6, R20). */
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { formatEuros } from '@/domain/money';

import { BIG_TEXT_SCALE } from '../shared/textScale';
import { AppText } from '../ui/AppText';
import { MOTION } from '../ui/motion';
import { useReducedMotion } from '../ui/reducedMotion';
import { FIXED, HERO_SHADOW, RADIUS } from '../ui/theme';
import type { HomeData } from './homeUseCases';
import { PaceChartView, PaceSentence, PaceStatus } from './Pace';
import { useCount } from './useCount';

export function Hero({ data }: { data: HomeData }) {
  const { canSpendCents, overspent, pace } = data;
  const still = useReducedMotion();
  const [euros, cents] = formatEuros(useCount(canSpendCents)).split(/(?=\.| €)/, 2);
  return (
    <View style={styles.hero}>
      {/* Two layers, because a gradient cannot change little by little. */}
      <Animated.View
        testID="hero-over"
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.over,
          {
            opacity: overspent ? 1 : 0,
            transitionProperty: 'opacity',
            transitionDuration: still ? 0 : MOTION.heroColor,
          },
        ]}
      />
      <View style={styles.top}>
        <AppText variant="strong" maxFontSizeMultiplier={BIG_TEXT_SCALE} style={styles.muted}>
          You can spend
        </AppText>
        {pace ? <PaceStatus pace={pace.pace} /> : null}
      </View>
      {/* It shrinks instead of breaking in the middle of the amount. */}
      <AppText
        testID="can-spend"
        variant="figure"
        accessibilityLabel={formatEuros(canSpendCents)}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.amount}
      >
        {euros}
        <AppText variant="figure" style={styles.cents}>
          {cents === ' €' ? cents : `${cents} €`}
        </AppText>
      </AppText>
      {pace ? <PaceSentence pace={pace.pace} /> : null}
      {pace ? <PaceChartView {...pace} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: 4,
    paddingTop: 20,
    paddingBottom: 16,
    paddingHorizontal: 20,
    borderRadius: RADIUS.hero,
    backgroundImage: FIXED.hero,
    boxShadow: HERO_SHADOW,
  },
  over: { borderRadius: RADIUS.hero, backgroundImage: FIXED.heroOver },
  // With large text, the pace goes to a second line.
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  muted: { color: FIXED.onHeroMuted },
  amount: {
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
    color: FIXED.onHero,
  },
  cents: { fontSize: 28, letterSpacing: 0, color: FIXED.onHero },
});
