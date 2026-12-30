/** R20: how fast I am spending, in words and in a chart. Every number comes from `domain/`. */
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { formatEuros } from '@/domain/money';
import type { ChartPoint, Pace, PaceChart } from '@/domain/pace';

import { formatDay } from '../shared/today';
import { BIG_TEXT_SCALE } from '../shared/textScale';
import { AppText } from '../ui/AppText';
import { DARK, FIXED, SPACE } from '../ui/theme';

/** The green block is dark in both themes, so the dots are always the light ones. */
const STATUS = {
  green: { text: 'On track', color: DARK.savings },
  yellow: { text: 'A little fast', color: DARK.budget },
  red: { text: "You're going fast", color: DARK.danger },
};

function sentence({ allowance, estimatedEnd }: Pace): string | null {
  switch (allowance.kind) {
    case 'per_day':
      return `You can spend ~${formatEuros(allowance.cents)} a day until ${formatDay(estimatedEnd)}`;
    case 'last_day':
      return `You can spend ~${formatEuros(allowance.cents)} today`;
    case 'nothing':
      return `Nothing left to spend until ${formatDay(estimatedEnd)}`;
    case 'late':
      return "Your salary hasn't arrived yet";
    case 'overspent':
      return null;
  }
}

/** With words, so that the color is not the only signal. */
export function PaceStatus({ pace }: { pace: Pace }) {
  const { text, color } = STATUS[pace.status];
  return (
    <View style={styles.status}>
      <View testID="pace-dot" style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="label" maxFontSizeMultiplier={BIG_TEXT_SCALE} style={styles.statusText}>
        {pace.overspent ? "You're over your plan" : text}
      </AppText>
    </View>
  );
}

/** The amount per day. */
export function PaceSentence({ pace }: { pace: Pace }) {
  const text = sentence(pace);
  return text ? (
    <AppText maxFontSizeMultiplier={BIG_TEXT_SCALE} style={styles.text}>
      {text}
    </AppText>
  ) : null;
}

const HEIGHT = 80;
const DOT = 4.5;
/** The space at each side of the chart, the screen's and the block's. */
const MARGIN = SPACE.screen + 20;

/**
 * My spending as a solid line, and the steady pace as a dashed one. As in v1, it has no axes:
 * only the first and the last date, and the end of the line.
 */
export function PaceChartView({ pace, chart }: { pace: Pace; chart: PaceChart }) {
  const width = useWindowDimensions().width - 2 * MARGIN;
  // Room for the dot and the strokes at the edges.
  const x = (point: ChartPoint) => DOT + point.x * (width - 2 * DOT);
  const y = (point: ChartPoint) => HEIGHT - DOT - point.y * (HEIGHT - 2 * DOT);
  const path = (points: ChartPoint[]) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p)} ${y(p)}`).join(' ');

  const { spent, line, endDate } = chart;
  const today = spent[spent.length - 1];
  const spentPath = path(spent);
  const area = `${spentPath} L ${x(today)} ${HEIGHT - DOT} Z`;
  const firstDay = formatDay(pace.points[0].date);
  const lastDay = formatDay(pace.points[pace.points.length - 1].date);
  // Once the salary is late, the line has already ended.
  const expected = pace.salaryLate ? '' : `${formatEuros(pace.expectedCents)} today, `;
  const label =
    `Spending from ${firstDay} to ${lastDay}: ${formatEuros(pace.spentCents)}. ` +
    `At a steady pace: ${expected}${formatEuros(pace.lineEndCents)} ` +
    `on ${formatDay(pace.estimatedEnd)}.`;
  const lineEnd = `${formatDay(endDate)} · ${formatEuros(pace.lineEndCents)}`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.chart, { width }]}
    >
      <Svg width={width} height={HEIGHT}>
        {/* Keyed by their shape: Android does not always redraw a path that changes in place. */}
        <Path key={`area ${area}`} d={area} fill={FIXED.onHero} fillOpacity={0.14} />
        <Path
          key={`line ${path(line)}`}
          d={path(line)}
          fill="none"
          stroke={FIXED.onHeroMuted}
          strokeOpacity={0.7}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <Path
          key={`spent ${spentPath}`}
          testID="pace-spent"
          d={spentPath}
          fill="none"
          stroke={FIXED.onHero}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={x(today)} cy={y(today)} r={DOT} fill={FIXED.onHero} />
      </Svg>
      <View style={styles.dates}>
        <AppText variant="detail" maxFontSizeMultiplier={BIG_TEXT_SCALE} style={styles.date}>
          {firstDay}
        </AppText>
        <AppText variant="detail" maxFontSizeMultiplier={BIG_TEXT_SCALE} style={styles.date}>
          {lineEnd}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  status: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 15,
    backgroundColor: FIXED.heroPill,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { flexShrink: 1, color: FIXED.onHero },
  text: { color: FIXED.onHero },
  chart: { paddingTop: 8, gap: 4 },
  dates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  date: { color: FIXED.onHeroMuted },
});
