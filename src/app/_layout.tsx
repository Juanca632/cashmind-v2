import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { SplashScreen, Stack } from 'expo-router';
import { DarkTheme, DefaultTheme, ThemeProvider as Navigation } from 'expo-router/react-navigation';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { use } from 'react';

import { DATABASE_NAME, initDatabase } from '@/data/openDatabase';
import { AutomaticPayments } from '@/features/cycle/AutomaticPayments';
import { AppLock } from '@/features/lock/AppLock';
import { StartDate } from '@/features/shared/startDate';
import { StartProvider } from '@/features/start/StartProvider';
import { DialogHost } from '@/features/ui/Dialog';
import { HideSplash } from '@/features/ui/HideSplash';
import { SHEET_OPTIONS } from '@/features/ui/Sheet';
import { SheetGuard } from '@/features/ui/sheetGuard';
import { FONT } from '@/features/ui/theme';
import { ThemeProvider, useColors, useIsDark } from '@/features/ui/ThemeProvider';
import { ToastHost } from '@/features/ui/Toast';

export { ErrorScreen as ErrorBoundary } from '@/features/ui/ErrorScreen';

/** A link to a sheet or to a pocket has the tabs under it, so there is always a way back. */
export const unstable_settings = { anchor: '(tabs)' };

// Until there is something to see: `HideSplash`.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });
  // Without the font, the app works with the one of the phone.
  if (!loaded && !error) return null;

  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <ThemeProvider>
        <AppLock>
          <StartProvider>
            <AutomaticPayments>
              <Screens />
            </AutomaticPayments>
          </StartProvider>
          <ToastHost />
          <DialogHost />
        </AppLock>
      </ThemeProvider>
    </SQLiteProvider>
  );
}

/** R18: until there is a start date, every route leads to the setup. */
function Screens() {
  const isSetUp = use(StartDate) !== null;
  const colors = useColors();
  const dark = useIsDark();
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <Navigation
      value={{
        ...base,
        colors: {
          ...base.colors,
          background: colors.background,
          card: colors.background,
          text: colors.text,
          primary: colors.primary,
          border: colors.line,
        },
      }}
    >
      <HideSplash />
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenLayout={({ children }) => <SheetGuard>{children}</SheetGuard>}
        screenOptions={{
          // On iOS, screens would start under the header.
          headerTransparent: false,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: FONT.bold, fontSize: 20 },
          headerTintColor: colors.text,
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Protected guard={isSetUp} redirectTo="setup">
          <Stack.Screen name="(tabs)" options={{ title: 'CashMind', headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="budgets/[id]/index" options={{ title: 'Budget' }} />
          <Stack.Screen name="savings/[id]/index" options={{ title: 'Pocket' }} />
          {SHEETS.map((name) => (
            <Stack.Screen key={name} name={name} options={SHEET_OPTIONS} />
          ))}
        </Stack.Protected>
        <Stack.Protected guard={!isSetUp}>
          <Stack.Screen name="setup" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </Navigation>
  );
}

const SHEETS = [
  'movements/new',
  'movements/[id]',
  'movements/payment/[id]',
  'plan/fixed/new',
  'plan/fixed/[id]',
  'budgets/new',
  'budgets/[id]/edit',
  'budgets/[id]/pay',
  'budgets/[id]/payment',
  'savings/new',
  'savings/[id]/edit',
  'savings/[id]/move',
  'opening',
];
