import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { DATABASE_NAME, initDatabase } from '@/data/openDatabase';

// Shown if the database cannot be opened or a screen fails.
export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <StatusBar style="dark" />
      {/* On iOS, screens would start under the header. */}
      <Stack screenOptions={{ headerTransparent: false }}>
        <Stack.Screen name="index" options={{ title: 'CashMind' }} />
        <Stack.Screen
          name="movements/new"
          options={{ title: 'New movement', presentation: 'modal' }}
        />
        <Stack.Screen
          name="movements/[id]"
          options={{ title: 'Edit movement', presentation: 'modal' }}
        />
        <Stack.Screen name="plan/index" options={{ title: 'Plan' }} />
        <Stack.Screen
          name="plan/fixed/new"
          options={{ title: 'New fixed cost', presentation: 'modal' }}
        />
        <Stack.Screen
          name="plan/fixed/[id]"
          options={{ title: 'Edit fixed cost', presentation: 'modal' }}
        />
      </Stack>
    </SQLiteProvider>
  );
}
