import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';

import { HapticTab } from '@/components/HapticTab';
import { IconSymbol } from '@/components/ui/IconSymbol';
import TabBarBackground from '@/components/ui/TabBarBackground';
import { Colors, FontSizes, Fonts } from '@/constants/Theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.brand,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarButton: HapticTab,
        tabBarBackground: TabBarBackground,
        tabBarLabelStyle: {
          fontFamily: Fonts.display,
          fontSize: FontSizes.caption,
        },
        tabBarStyle: Platform.select({
          ios: { position: 'absolute', borderTopColor: Colors.border },
          default: {
            backgroundColor: Colors.surface,
            borderTopColor: Colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
          },
        }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Load',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="tray.and.arrow.down.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scan',
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="qrcode.viewfinder" color={color} />,
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          title: 'Report',
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="doc.plaintext" color={color} />,
        }}
      />
    </Tabs>
  );
}
