/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#526058',
    background: '#F4F6F4',
    surface: '#FFFFFF',
    backgroundElement: '#EBF1EB',
    backgroundSelected: '#D9E5D9',
    primary: '#0D3822', // Deep Forest Green
    primaryDark: '#072415',
    accent: '#A8F53B', // Vibrant Lime
    accentMint: '#10B981',
    success: '#10B981',
    warning: '#F59F00',
    danger: '#E03131',
    border: '#E5EAE5',
    card: '#0D3822',
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    background: '#09130F', // Obsidian Green (LifeOS Dark aesthetic)
    surface: '#11221A',
    backgroundElement: '#183327',
    backgroundSelected: '#234737',
    primary: '#22C55E',
    primaryDark: '#064E3B',
    accent: '#22C55E',
    accentMint: '#10B981',
    success: '#10B981',
    warning: '#F59F00',
    danger: '#EF4444',
    border: '#1E382B',
    card: '#0D241B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
