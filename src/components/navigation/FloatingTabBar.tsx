// src/components/navigation/FloatingTabBar.tsx
//
// Liquid-glass floating tab bar (iOS-26-style):
//   - expo-blur surface with a saturated tint (light/dark), plus a translucent
//     token overlay so inactive regions stay legible; on Android the layer sits
//     under the dimezis blur and acts as the legibility fallback.
//   - hairline gradient border ring with a bright top rim (glass edge).
//   - morphing purple pill that springs between tabs with a subtle stretch.
//   - filled/outline icon swap, press-in scale, selection haptics.
//
// Label treatment: label text is always in the layout (opacity 0 for inactive,
// 1 for active) so tab heights never shift when switching tabs.

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, Animated,
  StyleSheet, LayoutChangeEvent, Platform, I18nManager,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import { FLOATING_TAB_BAR_HEIGHT } from '@/constants/layout';

// Horizontal inset of the pill within each tab slot
const PILL_H_INSET = SPACING.xs; // 4 px each side
const BAR_RADIUS = 30;
const RING_WIDTH = 1; // hairline gradient border ring
const INNER_RADIUS = BAR_RADIUS - RING_WIDTH;
const PILL_RADIUS = 24; // squircle-ish pill inside the slots
// RTL flips translateX; iOS blur keeps glass readable at lower intensity
const SIGN = I18nManager.isRTL ? -1 : 1;

export default function FloatingTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const activeIndex = state.index;
  const tabCount = state.routes.length;
  const tabWidth = barWidth > 0 ? barWidth / tabCount : 0;

  // ── Pill slide (spring) + morph (stretch while travelling) ─────────────────
  const pillX = useRef(new Animated.Value(0)).current;
  const pillStretch = useRef(new Animated.Value(1)).current;
  const hasPillInit = useRef(false);

  // One scale + label-opacity animation per tab, created once on mount.
  const [anims] = useState(() =>
    state.routes.map((_, i) => ({
      scale: new Animated.Value(i === activeIndex ? 1.08 : 1.0),
      labelOpacity: new Animated.Value(i === activeIndex ? 1.0 : 0.0),
      pressScale: new Animated.Value(1.0),
    }))
  );

  // Pill position: snap on first layout, spring (+ stretch) on later changes.
  useEffect(() => {
    if (tabWidth === 0) return;
    const target = activeIndex * tabWidth + PILL_H_INSET;
    if (!hasPillInit.current) {
      pillX.setValue(target);
      hasPillInit.current = true;
      return;
    }
    // Morph: pill stretches horizontally while in flight, settles back to 1.
    Animated.sequence([
      Animated.timing(pillStretch, {
        toValue: 1.14,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.spring(pillStretch, {
        toValue: 1,
        useNativeDriver: true,
        damping: 18,
        stiffness: 240,
        mass: 0.7,
      }),
    ]).start();
    Animated.spring(pillX, {
      toValue: target,
      useNativeDriver: true,
      damping: 21,
      stiffness: 210,
      mass: 0.85,
    }).start();
  }, [activeIndex, tabWidth]);

  // Per-tab icon scale + label fade on focus change.
  useEffect(() => {
    anims.forEach(({ scale, labelOpacity, pressScale }, i) => {
      const active = i === activeIndex;
      if (!active) pressScale.setValue(1.0);
      Animated.parallel([
        Animated.spring(scale, {
          toValue: active ? 1.08 : 1.0,
          useNativeDriver: true,
          damping: 15,
          stiffness: 220,
        }),
        Animated.timing(labelOpacity, {
          toValue: active ? 1.0 : 0.0,
          duration: 170,
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [activeIndex]);

  const handleLayout = (e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  };

  // Selection haptic — the light "tick" of switching tabs.
  const selectionHaptic = () => {
    Haptics.selectionAsync().catch(() => {});
  };

  return (
    <View
      style={[
        styles.container,
        { bottom: insets.bottom + SPACING.sm + 4 },
      ]}
    >
      <View style={styles.glass} onLayout={handleLayout}>
        {/* Hairline gradient border ring — bright rim at the top edge */}
        <LinearGradient
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          colors={[COLORS.tabBarRim, COLORS.tabBarGlassBorder]}
        />

        {/* Glass interior: blur + legibility overlay + content */}
        <View style={styles.inner}>
          <BlurView
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            intensity={isDark ? 34 : 42}
            tint={isDark ? 'dark' : 'light'}
            {...(Platform.OS === 'android'
              ? { experimentalBlurMethod: 'dimezisBlurView' as const }
              : {})}
          />
          {/* Translucent legibility layer over the blur (Android fallback) */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.overlay]}
          />

          {/* Morphing pill behind the active tab */}
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pill,
                {
                  width: tabWidth - PILL_H_INSET * 2,
                  transform: [
                    { translateX: Animated.multiply(pillX, SIGN) },
                    { scaleX: pillStretch },
                  ],
                },
              ]}
            >
              <LinearGradient
                style={StyleSheet.absoluteFill}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                colors={[COLORS.primary, COLORS.primaryDark]}
              />
              {/* Specular highlight on the pill's top edge */}
              <LinearGradient
                pointerEvents="none"
                style={styles.pillSheen}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
              />
            </Animated.View>
          )}

          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = activeIndex === index;
            // Glass bar: active marks in purple, inactive in muted text colour
            const color = isFocused ? COLORS.textOnPrimary : COLORS.textSecondary;

            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : route.name.replace('Tab', '');

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                selectionHaptic();
                navigation.navigate(route.name as never);
              }
            };

            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };

            return (
              <TouchableOpacity
                key={route.key}
                style={styles.tab}
                onPress={onPress}
                onLongPress={onLongPress}
                onPressIn={() => {
                  Animated.spring(anims[index].pressScale, {
                    toValue: 0.88,
                    useNativeDriver: true,
                    damping: 14,
                    stiffness: 300,
                  }).start();
                }}
                onPressOut={() => {
                  Animated.spring(anims[index].pressScale, {
                    toValue: 1,
                    useNativeDriver: true,
                    damping: 14,
                    stiffness: 300,
                  }).start();
                }}
                activeOpacity={1}
                accessibilityRole="tab"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              >
                <Animated.View
                  style={[
                    styles.tabInner,
                    {
                      transform: [
                        { scale: anims[index].scale },
                        { scale: anims[index].pressScale },
                      ],
                    },
                  ]}
                >
                  {options.tabBarIcon?.({ focused: isFocused, color, size: 22 })}
                  <Animated.Text
                    style={[
                      styles.label,
                      { color, opacity: anims[index].labelOpacity },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Animated.Text>
                </Animated.View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      left: SPACING.md, // 16px side gutter on both platforms
      right: SPACING.md,
      height: FLOATING_TAB_BAR_HEIGHT,
      borderRadius: BAR_RADIUS,
      // Elevation glow — navy bloom in light, quiet black bloom in dark
      ...Platform.select({
        ios: {
          shadowColor: COLORS.tabBarGlassShadow,
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: isDark ? 0.5 : 0.28,
          shadowRadius: 24,
        },
        android: { elevation: 14 },
      }),
    },
    // 1px gradient ring via padding — the border is a real gradient, not a line
    glass: {
      flex: 1,
      borderRadius: BAR_RADIUS,
      padding: RING_WIDTH,
    },
    inner: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: INNER_RADIUS,
      overflow: 'hidden',
      backgroundColor: 'transparent',
    },
    // Layered over the blur so inactive areas keep contrast (also the Android
    // fallback when the dimezis blur is disabled/slow)
    overlay: {
      backgroundColor: COLORS.tabBarGlassOverlay,
    },
    pill: {
      position: 'absolute',
      top: PILL_H_INSET,
      bottom: PILL_H_INSET,
      borderRadius: PILL_RADIUS,
      overflow: 'hidden',
      ...Platform.select({
        ios: {
          shadowColor: COLORS.primary,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: isDark ? 0.45 : 0.35,
          shadowRadius: 10,
        },
        android: { elevation: 6 },
      }),
    },
    pillSheen: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '50%',
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'stretch',
      // ≥44pt target: the cell is the full bar height and ≥1/tabCount width
      minWidth: 44,
    },
    tabInner: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    label: {
      fontSize: TYPOGRAPHY.fontSize.xs,
      fontFamily: TYPOGRAPHY.fontFamily.medium,
      lineHeight: 14,
    },
  });
