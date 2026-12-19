import { Platform } from 'react-native';

// NEARBY brand tokens — per docs/NEARBY_Frontend_Brand_Guidelines.pdf v1.0:
//   Navy #111252 (nav, authority) · Purple #4621BC (primary actions)
//   Lavender #EFEEFC (soft surfaces) · White #FFFFFF
//   Text #252733 / Secondary #687080 · Border #D9D8E8
//   Success #168A55 · Warning #B7791F · Error #C62828 · Info #2563EB
// Fonts: Inter (loaded in App.tsx via @expo-google-fonts/inter).

export const lightColors = {
  // Brand
  primary: '#4621BC',
  primaryLight: '#EFEEFC',
  primaryDark: '#371890',
  navy: '#111252',

  // Semantic
  success: '#168A55',
  successLight: '#EAF6EF',
  warning: '#B7791F',
  warningLight: '#FCF3E3',
  danger: '#C62828',
  dangerLight: '#FDECEA',
  info: '#2563EB',
  infoLight: '#EAF1FD',

  // Semantic box colors (error / success feedback boxes)
  errorBg: '#FDECEA',
  errorBorder: '#F5B8B0',
  errorText: '#C62828',
  successBg: '#EAF6EF',
  successBorder: '#9BD4B4',
  successText: '#0F6B40',
  warningBg: '#FCF3E3',
  warningBorder: '#EAC98A',
  warningText: '#8A5A19',

  // Surfaces — white and soft lavender
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceSecondary: '#EFEEFC',
  border: '#D9D8E8',
  divider: '#EFEEFC',
  inputBackground: '#F7F7FB',

  // Text — brand text colour scale
  textPrimary: '#252733',
  textSecondary: '#687080',
  textTertiary: '#8F97A8',
  textDisabled: '#C3C6D4',
  textOnPrimary: '#FFFFFF',

  // Tab bar — Navy per brand guidelines, purple marks the active action
  tabBar: '#111252',
  tabBarBorder: '#111252',
  onNavyMuted: '#A9ACD6',

  // Floating tab bar — liquid glass surfaces
  // overlay: translucent fill laid over the BlurView so inactive areas stay
  //   legible (also the Android fallback layer under reduced blur)
  // rim: light caught on the glass edge (top of the gradient border ring)
  // glassBorder: the darker end of the same border ring
  tabBarGlassOverlay: 'rgba(255,255,255,0.42)',
  tabBarRim: 'rgba(255,255,255,0.95)',
  tabBarGlassBorder: 'rgba(17,18,82,0.16)',
  tabBarGlassShadow: '#111252',

  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
};

export const darkColors = {
  // Brand — purple lifted for dark backgrounds, navy deepened
  primary: '#7A5CE0',
  primaryLight: '#262053',
  primaryDark: '#9D82EE',
  navy: '#16173D',

  // Semantic
  success: '#3D9E70',
  successLight: '#0E2418',
  warning: '#D69A3C',
  warningLight: '#241A08',
  danger: '#E4575C',
  dangerLight: '#2A1013',
  info: '#5C8DF0',
  infoLight: '#0E1A33',

  // Semantic box colors (error / success feedback boxes)
  errorBg: '#2A1013',
  errorBorder: '#5C2830',
  errorText: '#F08488',
  successBg: '#0E2418',
  successBorder: '#275940',
  successText: '#5EC48E',
  warningBg: '#241A08',
  warningBorder: '#6E5424',
  warningText: '#D69A3C',

  // Surfaces — near-black navy greys
  background: '#0E0F24',
  surface: '#181A33',
  surfaceSecondary: '#232549',
  border: '#2E3060',
  divider: '#181A33',
  inputBackground: '#232549',

  // Text — high contrast on dark navy
  textPrimary: '#F2F3F8',
  textSecondary: '#A6ABBD',
  textTertiary: '#7C8298',
  textDisabled: '#54586E',
  textOnPrimary: '#FFFFFF',

  // Tab bar
  tabBar: '#16173D',
  tabBarBorder: '#16173D',
  onNavyMuted: '#8E92C9',

  // Floating tab bar — liquid glass surfaces (dark mode: deeper tint, softer rim)
  tabBarGlassOverlay: 'rgba(14,15,36,0.46)',
  tabBarRim: 'rgba(255,255,255,0.16)',
  tabBarGlassBorder: 'rgba(255,255,255,0.10)',
  tabBarGlassShadow: '#000000',

  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
};

export type AppColors = typeof lightColors;

export const getCardStyle = (isDark: boolean) => ({
  backgroundColor: isDark ? darkColors.surface : lightColors.surface,
  ...(isDark
    ? { borderWidth: 1, borderColor: darkColors.border }
    : {
        ...Platform.select({
          ios: {
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.06,
            shadowRadius: 8,
          },
          android: { elevation: 3 },
        }),
      }),
});
