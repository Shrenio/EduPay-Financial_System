import React, { useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform, View, StyleSheet } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AuthScreen } from '../components/AuthScreen';
import { AuthUser, getAuthSession, hydrateAuthSession, subscribeAuth } from '../services/authService';

SplashScreen.preventAutoHideAsync().catch(() => {});

function TabsNavigator() {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 400);
  }, []);

  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 16);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0D3822',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#E5EAE5',
          height: 62 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 8,
          elevation: 12,
          shadowColor: '#0D3822',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.06,
          shadowRadius: 12,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={22} color={color as string} />
          ),
        }}
      />

      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Inbox',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={22} color={color as string} />
          ),
        }}
      />

      <Tabs.Screen
        name="pay"
        options={{
          title: 'Scan QR',
          tabBarIcon: () => (
            <View style={styles.scanBtn}>
              <Ionicons name="qr-code-outline" size={24} color="#0D3822" />
            </View>
          ),
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '800',
            color: '#0D3822',
            marginTop: 6,
          },
        }}
      />

      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'bar-chart' : 'bar-chart-outline'} size={22} color={color as string} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={22} color={color as string} />
          ),
        }}
      />

      <Tabs.Screen
        name="services"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  const [user, setUser] = useState<AuthUser | null>(getAuthSession);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    hydrateAuthSession().finally(() => {
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    });
    return subscribeAuth(setUser);
  }, []);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      {user ? <TabsNavigator /> : <AuthScreen />}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  scanBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#A8F53B',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -24,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    elevation: 6,
    shadowColor: '#0D3822',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
});
