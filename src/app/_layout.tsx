import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { use } from 'react';

import { DATABASE_NAME, initDatabase } from '@/data/openDatabase';
import { AutomaticPayments } from '@/features/cycle/AutomaticPayments';
import { AppLock } from '@/features/lock/AppLock';
import { SettingsButton } from '@/features/settings/SettingsButton';
import { StartDate } from '@/features/shared/startDate';
import { StartProvider } from '@/features/start/StartProvider';

// Shown if the database cannot be opened or a screen fails.
export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <StatusBar style="dark" />
      <AppLock>
        <StartProvider>
          <AutomaticPayments>
            <Screens />
          </AutomaticPayments>
        </StartProvider>
      </AppLock>
    </SQLiteProvider>
  );
}

/** R18: until there is a start date, every route leads to the setup. */
function Screens() {
  const isSetUp = use(StartDate) !== null;
  return (
    // On iOS, screens would start under the header.
    <Stack screenOptions={{ headerTransparent: false }}>
      <Stack.Protected guard={isSetUp} redirectTo="setup">
        <Stack.Screen
          name="index"
          options={{ title: 'CashMind', headerRight: () => <SettingsButton /> }}
        />
        <Stack.Screen name="movements/index" options={{ title: 'All movements' }} />
        <Stack.Screen
          name="movements/new"
          options={{ title: 'New movement', presentation: 'modal' }}
        />
        <Stack.Screen
          name="movements/[id]"
          options={{ title: 'Edit movement', presentation: 'modal' }}
        />
        <Stack.Screen
          name="movements/payment/[id]"
          options={{ title: 'Edit payment', presentation: 'modal' }}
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
        <Stack.Screen name="spending" options={{ title: 'Spending' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="pockets" options={{ title: 'Pockets' }} />
        <Stack.Screen name="budgets/new" options={{ title: 'New budget', presentation: 'modal' }} />
        <Stack.Screen name="budgets/[id]/index" options={{ title: 'Budget' }} />
        <Stack.Screen
          name="budgets/[id]/edit"
          options={{ title: 'Edit budget', presentation: 'modal' }}
        />
        <Stack.Screen
          name="budgets/[id]/pay"
          options={{ title: 'Pay budget', presentation: 'modal' }}
        />
        <Stack.Screen
          name="budgets/[id]/payment"
          options={{ title: 'Edit payment', presentation: 'modal' }}
        />
        <Stack.Screen
          name="savings/new"
          options={{ title: 'New savings pocket', presentation: 'modal' }}
        />
        <Stack.Screen name="savings/[id]/index" options={{ title: 'Pocket' }} />
        <Stack.Screen
          name="savings/[id]/edit"
          options={{ title: 'Rename pocket', presentation: 'modal' }}
        />
        <Stack.Screen
          name="savings/[id]/move"
          options={{ title: 'Move money', presentation: 'modal' }}
        />
        <Stack.Screen
          name="opening"
          options={{ title: 'Opening balances', presentation: 'modal' }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!isSetUp}>
        <Stack.Screen name="setup" options={{ title: 'CashMind' }} />
      </Stack.Protected>
    </Stack>
  );
}
