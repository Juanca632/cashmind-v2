import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { View } from 'react-native';

import { TAB_TEXT_SCALE } from '../shared/textScale';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { FONT } from './theme';
import { themed, useColors } from './ThemeProvider';
import { Touchable } from './Touchable';

/** Without the space for the phone's own bar. */
export const TAB_BAR_HEIGHT = 68;

const TABS: Record<string, { title: string; icon: IconName }> = {
  index: { title: 'Home', icon: 'home' },
  movements: { title: 'Movements', icon: 'list' },
  pockets: { title: 'Pockets', icon: 'wallet' },
  plan: { title: 'Plan', icon: 'sliders' },
};

/** The four parts of the app, with the action that I use the most in the middle. */
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const styles = useStyles();
  const colors = useColors();
  const tabs = state.routes.map((route, i) => {
    const { title, icon } = TABS[route.name];
    const selected = i === state.index;
    return (
      <Touchable
        key={route.key}
        accessibilityRole="tab"
        accessibilityLabel={title}
        accessibilityState={{ selected }}
        style={styles.tab}
        onPress={() => navigateToTab(route.key)}
      >
        <View style={[styles.mark, selected && styles.marked]}>
          <Icon name={icon} size={22} color={selected ? colors.primary : colors.textMuted} />
        </View>
        <AppText
          maxFontSizeMultiplier={TAB_TEXT_SCALE}
          numberOfLines={1}
          adjustsFontSizeToFit
          color={selected ? 'primary' : 'textMuted'}
          style={styles.title}
        >
          {title}
        </AppText>
      </Touchable>
    );
  });
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { height: TAB_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}
    >
      {tabs.slice(0, 2)}
      <View style={styles.tab}>
        <Touchable
          accessibilityLabel="Add movement"
          style={styles.add}
          onPress={() => router.navigate('/movements/new')}
        >
          <Icon name="plus" size={26} color={colors.onPrimary} />
        </Touchable>
      </View>
      {tabs.slice(2)}
    </View>
  );
}

const useStyles = themed((colors) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.card,
  },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  title: { fontFamily: FONT.bold, fontSize: 12, lineHeight: 16 },
  // Color is not the only sign of where I am.
  mark: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 14 },
  marked: { backgroundColor: colors.savingsTint },
  add: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.primary,
  },
}));
