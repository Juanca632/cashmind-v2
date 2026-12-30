import { setBackgroundColorAsync } from 'expo-system-ui';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Appearance, StyleSheet, useColorScheme, type ColorSchemeName } from 'react-native';

import { getSettings } from '@/data/settings';
import { useDb } from '@/data/useDb';
import type { ThemeChoice } from '@/domain/types';

import { setTheme } from '../settings/settingsUseCases';
import { DARK, LIGHT, type Colors } from './theme';

interface Theme {
  choice: ThemeChoice;
  /** Saves the choice, and shows it at once. */
  choose: (choice: ThemeChoice) => Promise<void>;
}

const ThemeContext = createContext<Theme>({ choice: 'auto', choose: async () => {} });

export const useThemeChoice = () => use(ThemeContext);

const isDark = (choice: ThemeChoice, phone: ColorSchemeName | null | undefined) =>
  choice === 'auto' ? phone === 'dark' : choice === 'dark';

export function useIsDark(): boolean {
  return isDark(use(ThemeContext).choice, useColorScheme());
}

/** It also works outside the provider, as on the error screen: there, it follows the phone. */
export function useColors(): Colors {
  return useIsDark() ? DARK : LIGHT;
}

/** Styles that depend on the theme: `const useStyles = themed((colors) => ({ … }))`. */
export function themed<T extends Parameters<typeof StyleSheet.create>[0]>(
  create: (colors: Colors) => T,
): () => Readonly<T> {
  const light = StyleSheet.create(create(LIGHT));
  const dark = StyleSheet.create(create(DARK));
  return function useThemedStyles() {
    return useIsDark() ? dark : light;
  };
}

/** Reads the chosen theme before showing anything, so that the app never opens in the other one. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [choice, setChoice] = useState<ThemeChoice | null>(null);
  const phone = useColorScheme();

  useEffect(() => {
    let active = true;
    getSettings(db).then(
      ({ theme }) => active && setChoice(theme),
      // The screens report what is wrong with the database; the theme must not hide it.
      () => active && setChoice('auto'),
    );
    return () => {
      active = false;
    };
  }, [db]);

  // The native pieces follow it too: the calendar, the keyboard and the headers.
  useEffect(() => {
    if (choice) Appearance.setColorScheme(choice);
  }, [choice]);

  const dark = isDark(choice ?? 'auto', phone);
  useEffect(() => {
    void setBackgroundColorAsync((dark ? DARK : LIGHT).background);
  }, [dark]);

  const choose = useCallback(
    async (next: ThemeChoice) => {
      await setTheme(db, next);
      setChoice(next);
    },
    [db],
  );

  if (choice === null) return null;
  return <ThemeContext value={{ choice, choose }}>{children}</ThemeContext>;
}
