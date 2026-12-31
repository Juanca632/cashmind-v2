import { router } from 'expo-router';
import { use } from 'react';
import { FlatList, View } from 'react-native';

import { useDb } from '@/data/useDb';
import { formatEuros } from '@/domain/money';

import { useLoaded } from '../cycle/useLoaded';
import { MovementRow, rowKey } from '../movements/MovementRows';
import { setSavingsDone } from '../savings/savingsUseCases';
import { StartDate } from '../shared/startDate';
import { formatDate } from '../shared/today';
import { Tile, Tiles } from '../shared/Tiles';
import { useFormAction } from '../shared/useFormAction';
import { useOpenPlanAfterSetup } from '../start/StartProvider';
import { Button, IconButton, LinkButton } from '../ui/Button';
import { Empty, Note, SectionTitle } from '../ui/Card';
import { haptics } from '../ui/haptics';
import { TabHeader } from '../ui/Screen';
import { RADIUS, SPACE } from '../ui/theme';
import { themed } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';
import { Hero } from './Hero';
import { loadHome, type HomeData } from './homeUseCases';
import { Upcoming } from './Upcoming';

const addMovement = () => router.navigate('/movements/new');

/**
 * R15, R20, R29: what I can spend, the pace, the balance, what is still to save, the upcoming
 * payments and the movements of this cycle.
 * Screens open with `navigate`, not `push`, so that a double tap does not open two.
 */
export function HomeScreen() {
  const styles = useStyles();
  const { data, reload } = useLoaded(loadHome);
  useOpenPlanAfterSetup();

  return (
    <View style={styles.screen}>
      <TabHeader title="Home">
        <IconButton
          icon="settings"
          accessibilityLabel="Settings"
          onPress={() => router.navigate('/settings')}
        />
      </TabHeader>
      {data ? (
        <FlatList
          data={data.rows}
          keyExtractor={rowKey}
          // The rows make one card between them, and only those in sight are drawn.
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.row,
                index === 0 && styles.first,
                index === data.rows.length - 1 && styles.last,
              ]}
            >
              <MovementRow row={item} data={data} />
            </View>
          )}
          contentContainerStyle={styles.list}
          // The numbers scroll with the list: with large text, they would leave no room for it.
          ListHeaderComponent={<Summary data={data} onDone={reload} />}
          ListEmptyComponent={
            <Empty
              icon="list"
              title="No movements yet"
              detail="Your expenses and income will show here."
            >
              <Button kind="secondary" title="Add an expense" onPress={addMovement} />
            </Empty>
          }
        />
      ) : null}
    </View>
  );
}

function Summary({ data, onDone }: { data: HomeData; onDone: () => Promise<HomeData | null> }) {
  const styles = useStyles();
  const { balanceCents, savings, savingsPending, salaryTooLow, upcoming } = data;
  const startDate = use(StartDate);
  return (
    <View style={styles.summary}>
      <Hero data={data} />
      {salaryTooLow ? (
        <Note
          tint="budget"
          title="Your salary does not cover your fixed costs"
          action={{ title: 'See my plan', onPress: () => router.navigate('/plan') }}
        />
      ) : null}
      <OverspentNote data={data} />
      <Tiles>
        <Tile
          title="Balance"
          amountCents={balanceCents}
          detail="All your money, pockets included"
          label={`Balance ${formatEuros(balanceCents)}`}
        />
        {savings ? (
          <Tile
            title="Still to save"
            amountCents={savings.pendingCents}
            detail={
              `${savings.done ? 'Done · ' : ''}${formatEuros(savings.savedCents)} of ` +
              `${formatEuros(savings.goalCents)} saved`
            }
            label={`${formatEuros(savings.pendingCents)} still to save this cycle`}
          >
            {savingsPending ? <DoneButton onDone={onDone} /> : null}
          </Tile>
        ) : null}
      </Tiles>
      {/* R18: without a salary since the start date, the cycle is not complete. */}
      {!savings && startDate ? (
        <Empty
          icon="arrowDown"
          title="Start with your last salary"
          detail={
            `Record everything since ${formatDate(startDate)}, your salary included. ` +
            'The app records your fixed costs.'
          }
        >
          <Button
            title="Record my salary"
            onPress={() => router.navigate('/movements/new?kind=salary')}
          />
        </Empty>
      ) : null}
      <Upcoming payments={upcoming} />
      <SectionTitle
        title={savings ? 'Movements of this cycle' : 'Movements'}
        action={{
          title: 'See all',
          accessibilityLabel: 'See all movements',
          onPress: () => router.navigate('/movements'),
        }}
      />
    </View>
  );
}

/** R6, R11: can spend is below 0. What gives money back to it. */
function OverspentNote({ data }: { data: HomeData }) {
  if (!data.overspent) return null;
  if (data.savings && data.savingsPending) {
    return (
      <Note tint="danger" title="What you can do">
        {`Stop saving for this cycle: “Done for this cycle” gives you back ${formatEuros(data.savings.pendingCents)}.`}
      </Note>
    );
  }
  return (
    <Note
      tint="danger"
      title="What you can do"
      action={{ title: 'See my pockets', onPress: () => router.navigate('/pockets') }}
    >
      Spend only what you must until your next salary: from here, it comes out of money that is set
      aside for something else.
    </Note>
  );
}

/** R11: stops the reminder without changing the plan. */
function DoneButton({ onDone }: { onDone: () => Promise<HomeData | null> }) {
  const db = useDb();
  // The screen stays open, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function done(): Promise<boolean> {
    await setSavingsDone(db, true);
    const data = await onDone();
    haptics.saved();
    if (data) {
      showToast(`Savings done for this cycle. You can spend ${formatEuros(data.canSpendCents)}.`);
    }
    return false;
  }

  return <LinkButton title="Done for this cycle" disabled={busy} onPress={() => run(done)} />;
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingTop: 8, paddingBottom: 24, paddingHorizontal: SPACE.screen },
  summary: { gap: SPACE.block, paddingBottom: SPACE.block },
  row: { backgroundColor: colors.card, overflow: 'hidden' },
  first: {
    paddingTop: 8,
    borderTopLeftRadius: RADIUS.card,
    borderTopRightRadius: RADIUS.card,
  },
  last: {
    paddingBottom: 8,
    borderBottomLeftRadius: RADIUS.card,
    borderBottomRightRadius: RADIUS.card,
  },
}));
