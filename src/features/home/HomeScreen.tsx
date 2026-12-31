import { router } from 'expo-router';
import { use } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { MovementRow, rowKey } from '../movements/MovementRows';
import { setSavingsDone } from '../savings/savingsUseCases';
import { StartDate } from '../shared/startDate';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { useOpenPlanAfterSetup } from '../start/StartProvider';
import { loadHome, type HomeData } from './homeUseCases';
import { PaceChartView, PaceSummary } from './Pace';
import { Upcoming } from './Upcoming';
import { MAX_TEXT_SCALE } from '../shared/textScale';

/**
 * R15, R20, R29: what I can spend, the pace, the balance, what is still to save, the upcoming
 * payments and the movements of this cycle.
 * Screens open with `navigate`, not `push`, so that a double tap does not open two.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { data, reload } = useLoaded(loadHome);
  useOpenPlanAfterSetup();

  if (!data) return null;

  return (
    <View style={styles.screen}>
      <FlatList
        data={data.rows}
        keyExtractor={rowKey}
        renderItem={({ item }) => <MovementRow row={item} data={data} />}
        contentContainerStyle={styles.list}
        // The numbers scroll with the list: with large text, they would leave no room for it.
        ListHeaderComponent={<Summary data={data} onDone={reload} />}
        ListHeaderComponentStyle={styles.header}
        ListEmptyComponent={
          <Text style={styles.empty}>No movements yet. Record your first one.</Text>
        }
      />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          style={styles.add}
          onPress={() => router.navigate('/movements/new')}
        >
          <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.addText}>
            Add movement
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function Summary({ data, onDone }: { data: HomeData; onDone: () => Promise<unknown> }) {
  const { balanceCents, canSpendCents, overspent, savings, savingsPending, salaryTooLow, pace } =
    data;
  const startDate = use(StartDate);
  return (
    <>
      <View style={styles.summary}>
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.text}>
          You can spend
        </Text>
        <Text
          testID="can-spend"
          style={[styles.canSpend, overspent && styles.overspent]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
        >
          {formatEuros(canSpendCents)}
        </Text>
        {pace ? <PaceSummary pace={pace.pace} /> : null}
        {salaryTooLow ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={[styles.text, styles.overspent]}>
            Your salary does not cover your fixed costs
          </Text>
        ) : null}
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.text}>
          Balance {formatEuros(balanceCents)}
        </Text>
        {savings ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.text}>
            {formatEuros(savings.pendingCents)} still to save this cycle
          </Text>
        ) : null}
        {/* R18: without a salary since the start date, the cycle is not complete. */}
        {!savings && startDate ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.reminder}>
            Record everything since {formatDate(startDate)}, your salary included. The app records
            your fixed costs.
          </Text>
        ) : null}
        {savingsPending ? <DoneButton onDone={onDone} /> : null}
        {pace ? <PaceChartView {...pace} /> : null}
      </View>
      <View style={styles.links}>
        <LinkButton title="Plan" onPress={() => router.navigate('/plan')} />
        <LinkButton title="Pockets" onPress={() => router.navigate('/pockets')} />
        <LinkButton title="Spending" onPress={() => router.navigate('/spending')} />
        <LinkButton title="All movements" onPress={() => router.navigate('/movements')} />
      </View>
      <Upcoming payments={data.upcoming} />
    </>
  );
}

/** R11: stops the reminder without changing the plan. */
function DoneButton({ onDone }: { onDone: () => Promise<unknown> }) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function done(): Promise<boolean> {
    await setSavingsDone(db, true);
    await onDone();
    return false;
  }

  return <LinkButton title="Done for this cycle" disabled={busy} onPress={() => run(done)} />;
}

interface LinkButtonProps {
  title: string;
  disabled?: boolean;
  onPress: () => void;
}

function LinkButton({ title, disabled, onPress }: LinkButtonProps) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} style={styles.link} onPress={onPress}>
      <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={styles.linkText}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: 16 },
  // The grey reaches the edges of the screen.
  header: { marginHorizontal: -16 },
  summary: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    gap: 4,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  text: { fontSize: 16, textAlign: 'center', color: colors.text },
  reminder: { paddingTop: 8, fontSize: 16, textAlign: 'center', color: colors.textMuted },
  canSpend: { fontSize: 56, fontWeight: 'bold', color: colors.text },
  overspent: { color: colors.danger },
  // The four links fit in one line on a small phone. With large text, they go to a second one.
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  linkText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  empty: { paddingVertical: 48, textAlign: 'center', fontSize: 16, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 12 },
  add: {
    minHeight: 52,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  addText: { fontSize: 18, fontWeight: '600', color: colors.onPrimary },
});
