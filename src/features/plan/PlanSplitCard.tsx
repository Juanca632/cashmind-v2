import { View } from 'react-native';

import { formatEuros } from '@/domain/money';

import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';
import type { Colors } from '../ui/theme';
import { themed, useColors } from '../ui/ThemeProvider';
import type { Plan } from './planUseCases';

/** Where my salary goes with this plan, and what is set aside now (R4, R23). */
export function PlanSplitCard({ plan }: { plan: Plan }) {
  const { split, check, savingsPercent, totalCents, setAsideCents } = plan;
  const styles = useStyles();
  const colors = useColors();
  if (!split || !check) {
    return (
      <Card>
        <Line title="Fixed costs" amountCents={totalCents} />
        <AppText color="textMuted">
          Record a salary to see how much your fixed costs weigh and the most you can save.
        </AppText>
        <SetAside amountCents={setAsideCents} />
      </Card>
    );
  }

  const parts: { title: string; color: keyof Colors; amountCents: number; share: number }[] = [
    { title: `Fixed costs, ${check.fixedPercent} %`, color: 'expense', ...split.fixed },
    {
      // R24: it is not that % of the salary when it does not fit.
      title: check.ok ? `Savings, ${savingsPercent ?? 0} %` : 'Savings, only what fits',
      color: 'savings',
      ...split.savings,
    },
    { title: 'Free to spend', color: 'income', ...split.free },
  ];
  return (
    <Card>
      <AppText variant="label" color="textMuted">
        Your salary of {formatEuros(split.salaryCents)} goes to
      </AppText>
      <View
        style={styles.bar}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {parts.map(({ title, color, share }) =>
          share > 0 ? (
            <View
              key={title}
              testID="plan-part"
              style={[styles.part, { flexGrow: share, backgroundColor: colors[color] }]}
            />
          ) : null,
        )}
      </View>
      {parts.map(({ title, color, amountCents }) => (
        <Line key={title} title={title} color={color} amountCents={amountCents} />
      ))}
      <SetAside amountCents={setAsideCents} />
    </Card>
  );
}

function SetAside({ amountCents }: { amountCents: number }) {
  const styles = useStyles();
  return (
    <View style={styles.setAside}>
      <Line title="Set aside now" amountCents={amountCents} />
      <AppText variant="detail" color="textMuted">
        Kept for the next payments of your fixed costs.
      </AppText>
    </View>
  );
}

interface LineProps {
  title: string;
  amountCents: number;
  /** Its color in the bar. */
  color?: keyof Colors;
}

/** Read as one: "Free to spend: 820 €". */
function Line({ title, amountCents, color }: LineProps) {
  const styles = useStyles();
  const colors = useColors();
  const amount = formatEuros(amountCents);
  return (
    <View accessible accessibilityLabel={`${title}: ${amount}`} style={styles.line}>
      {color ? <View style={[styles.dot, { backgroundColor: colors[color] }]} /> : null}
      <AppText style={styles.title}>{title}</AppText>
      <AppText variant="amount" style={styles.amount}>
        {amount}
      </AppText>
    </View>
  );
}

const useStyles = themed((colors) => ({
  bar: { flexDirection: 'row', gap: 3, height: 16, borderRadius: 8, overflow: 'hidden' },
  part: { flexBasis: 0, borderRadius: 3 },
  // With large text, the amount goes below.
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  dot: { width: 12, height: 12, borderRadius: 4 },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', minWidth: '50%' },
  amount: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  setAside: { gap: 2, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
}));
