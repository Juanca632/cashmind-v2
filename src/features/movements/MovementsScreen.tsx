import { router } from 'expo-router';
import { SectionList, View } from 'react-native';

import { useLoaded } from '../cycle/useLoaded';
import { SpendingView } from '../spending/SpendingView';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Empty } from '../ui/Card';
import { TabHeader } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { RADIUS, SPACE } from '../ui/theme';
import { themed } from '../ui/ThemeProvider';
import { dayTitle } from './labels';
import { MovementRow, rowKey } from './MovementRows';
import { loadMovementDays } from './movementUseCases';

const VIEWS = ['list', 'categories'] as const;
export type MovementsView = (typeof VIEWS)[number];

const VIEW_LABELS: Record<MovementsView, string> = { list: 'List', categories: 'By category' };

/** Every movement by day, or what I have spent this cycle by category. */
export function MovementsScreen({ view }: { view: MovementsView }) {
  const styles = useStyles();
  return (
    <View style={styles.screen}>
      <TabHeader title="Movements" />
      <View style={styles.views}>
        <Segmented
          label="View"
          options={VIEWS}
          labels={VIEW_LABELS}
          selected={view}
          // In the address, so that a link can open either of them.
          onSelect={(next) => router.setParams({ view: next })}
        />
      </View>
      {view === 'list' ? <MovementList /> : <SpendingView />}
    </View>
  );
}

/** Most recent first. The first screen only shows those of the current cycle. */
function MovementList() {
  const styles = useStyles();
  const { data } = useLoaded(loadMovementDays);

  if (!data) return null;

  return (
    <SectionList
      testID="movement-list"
      style={styles.screen}
      sections={data.days.map(({ date, rows }) => ({ key: date, data: rows }))}
      keyExtractor={rowKey}
      stickySectionHeadersEnabled={false}
      // Fills the first screen at once: a day with one movement counts as three.
      initialNumToRender={30}
      renderSectionHeader={({ section }) => (
        <AppText
          variant="label"
          color="textMuted"
          accessibilityRole="header"
          style={styles.dayTitle}
        >
          {dayTitle(section.key, data.today)}
        </AppText>
      )}
      // Each row draws its part of the card of its day, so that a long day is virtualized too.
      renderItem={({ item, index, section }) => (
        <View
          style={[
            styles.row,
            index === 0 && styles.first,
            index === section.data.length - 1 && styles.last,
          ]}
        >
          <MovementRow row={item} data={data} hideDate />
        </View>
      )}
      contentContainerStyle={styles.list}
      ListFooterComponent={
        <Button
          title="Opening balances"
          kind="secondary"
          onPress={() => router.navigate('/opening')}
        />
      }
      ListFooterComponentStyle={styles.footer}
      ListEmptyComponent={
        <Empty
          icon="list"
          title="No movements yet"
          detail="What you spend and what you receive will show here, day by day."
        >
          <Button title="Record the first one" onPress={() => router.navigate('/movements/new')} />
        </Empty>
      }
    />
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  views: { paddingHorizontal: SPACE.screen, paddingBottom: 8 },
  list: { paddingHorizontal: SPACE.screen, paddingTop: 4, paddingBottom: 24 },
  dayTitle: { paddingTop: 12, paddingBottom: 8 },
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
  footer: { paddingTop: 20 },
}));
