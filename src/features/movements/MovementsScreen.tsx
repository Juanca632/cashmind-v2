import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { SecondaryButton } from '../shared/formControls';
import { MovementRow, rowKey } from './MovementRows';
import { loadMovements } from './movementUseCases';

/** Every movement, most recent first. The first screen only shows those of the current cycle. */
export function MovementsScreen() {
  const insets = useSafeAreaInsets();
  const { data } = useLoaded(loadMovements);

  if (!data) return null;

  return (
    <FlatList
      style={styles.screen}
      data={data.rows}
      keyExtractor={rowKey}
      renderItem={({ item }) => <MovementRow row={item} data={data} />}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 12 }]}
      ListFooterComponent={
        <View style={styles.footer}>
          <SecondaryButton title="Opening balances" onPress={() => router.navigate('/opening')} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>No movements yet.</Text>}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: 16 },
  footer: { paddingTop: 20 },
  empty: { paddingVertical: 48, textAlign: 'center', fontSize: 16, color: colors.textMuted },
});
