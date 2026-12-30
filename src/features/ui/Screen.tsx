import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { SPACE, TOUCH } from './theme';
import { themed } from './ThemeProvider';

/** The top of a tab. The screens that open over the tabs have the header of the stack. */
export function TabHeader({ title, children }: { title: string; children?: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.header, { paddingTop: insets.top + 8, minHeight: insets.top + 8 + TOUCH + 8 }]}
    >
      <AppText variant="title" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** A screen that scrolls, with the same margins and gaps as the others. */
export function ScrollScreen({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
    >
      {children}
    </ScrollView>
  );
}

const useStyles = themed((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SPACE.screen,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  title: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: SPACE.block, paddingTop: 8, paddingHorizontal: SPACE.screen },
}));
