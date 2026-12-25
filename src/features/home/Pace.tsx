/** R20: how fast I am spending, in words and in a chart. Every number comes from `domain/`. */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { formatEuros } from '@/domain/money';
import type { ChartPoint, Pace, PaceChart } from '@/domain/pace';

import { colors } from '../colors';
import { formatDay } from '../shared/today';
import { MAX_TEXT_SCALE } from '../shared/textScale';

const STATUS = {
  green: { text: 'On track', color: colors.onTrack },
  yellow: { text: 'A little fast', color: colors.aLittleFast },
  red: { text: "You're going fast", color: colors.goingFast },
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

/** The status, with words so that the color is not the only signal, and the amount per day. */
export function PaceSummary({ pace }: { pace: Pace }) {
  const { text, color } = STATUS[pace.status];
  const allowance = sentence(pace);
  return (
    <View style={styles.summary}>
      <View style={styles.status}>
        <View testID="pace-dot" style={[styles.dot, { backgroundColor: color }]} />
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.statusText}>
          {pace.overspent ? "You're over your plan" : text}
        </Text>
      </View>
      {allowance ? (
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.text}>
          {allowance}
        </Text>
      ) : null}
    </View>
  );
}

const HEIGHT = 96;
const DOT = 4;
/** The space at each side of the chart, the same as the summary around it. */
const MARGIN = 24;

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
        <Path key={`area ${area}`} d={area} fill={colors.primary} fillOpacity={0.12} />
        <Path
          key={`line ${path(line)}`}
          d={path(line)}
          fill="none"
          stroke={colors.border}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <Path
          key={`spent ${spentPath}`}
          testID="pace-spent"
          d={spentPath}
          fill="none"
          stroke={colors.primary}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={x(today)} cy={y(today)} r={DOT} fill={colors.primary} />
      </Svg>
      <View style={styles.dates}>
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.date}>
          {firstDay}
        </Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.date}>
          {lineEnd}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Apart from the balance and what is still to save.
  summary: { alignItems: 'center', gap: 4, paddingBottom: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  statusText: { flexShrink: 1, fontSize: 18, fontWeight: '600', color: colors.text },
  text: { fontSize: 16, textAlign: 'center', color: colors.text },
  chart: { paddingTop: 12, gap: 4 },
  dates: { flexDirection: 'row', justifyContent: 'space-between' },
  date: { fontSize: 13, color: colors.textMuted },
});
