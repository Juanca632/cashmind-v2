import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/features/ui/TabBar';
import { useReducedMotion } from '@/features/ui/reducedMotion';

const renderTabBar = (props: React.ComponentProps<typeof TabBar>) => <TabBar {...props} />;

export default function TabsLayout() {
  const still = useReducedMotion();
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{ headerShown: false, animation: still ? 'none' : 'fade' }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="movements" options={{ title: 'Movements' }} />
      <Tabs.Screen name="pockets" options={{ title: 'Pockets' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
    </Tabs>
  );
}
