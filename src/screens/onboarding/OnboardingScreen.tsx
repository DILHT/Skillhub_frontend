// src/screens/onboarding/OnboardingScreen.tsx
// Welcoming, personalising onboarding — four steps: brand welcome, intent
// (role), interests (live skill categories → recommendations seeds), and
// location (GPS with consent, manual fallback). Skip at any point completes
// with sensible defaults. Answers persist via onboardingPrefs and are picked
// up by the register screen and discovery defaults.

import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, ActivityIndicator,
  StyleSheet, TouchableOpacity, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Button, Chip } from '@/components/common';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import { serviceService } from '@/service/serviceService';
import { saveOnboardingPrefs, readOnboardingPrefs, OnboardingPrefs } from '@/utils/onboardingPrefs';

type Step = 0 | 1 | 2 | 3;
type Intent = OnboardingPrefs['role'];

const STEPS: Step[] = [0, 1, 2, 3];

export default function OnboardingScreen({ onDone }: Props) {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const [step, setStep] = useState<Step>(0);
  const scrollRef = useRef<ScrollView>(null);

  // ── personalisation state ──────────────────────────────────────────────────
  const [intent, setIntent] = useState<Intent | undefined>(undefined);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [categoriesState, setCategoriesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [area, setArea] = useState('');
  const [locationState, setLocationState] = useState<'idle' | 'locating' | 'located' | 'manual' | 'denied'>('idle');
  const [resolvedArea, setResolvedArea] = useState<string | undefined>(undefined);

  // Any persisted answers from a previous install survive reinstalls; prefill.
  useEffect(() => {
    readOnboardingPrefs().then((prefs) => {
      if (prefs.role) setIntent(prefs.role);
      if (prefs.interestIds.length) setSelected(new Set(prefs.interestIds));
      if (prefs.location) {
        setArea(prefs.location.label);
        setResolvedArea(prefs.location.label);
      }
    });
    serviceService
      .getCategories()
      .then((cats) => {
        setCategories(cats.slice(0, 12).map((c) => ({ id: c.id, name: c.name })));
        setCategoriesState('ready');
      })
      .catch(() => setCategoriesState('error'));
  }, []);

  const finish = async (overrides?: Partial<OnboardingPrefs>) => {
    try {
      await saveOnboardingPrefs({
        role: intent,
        interestIds: [...selected],
        location: resolvedArea ? { label: resolvedArea } : undefined,
        ...overrides,
      });
      await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    } catch {
      // Storage failure must not trap the user — continue to the app
    }
    onDone();
  };

  const goNext = () => setStep((prev) => Math.min(3, prev + 1) as Step);

  // ── LOCATION step helpers ──────────────────────────────────────────────────
  const useMyLocation = async () => {
    setLocationState('locating');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationState('denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: 3 });
      let label = 'Your area';
      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        const place = places[0];
        const city = [place?.city ?? place?.district, place?.region].filter(Boolean).join(', ');
        if (city) label = city;
      } catch {
        // Reverse geocoding is a nicety — coordinates are still saved
      }
      setResolvedArea(label);
      setArea(label);
      setLocationState('located');
    } catch {
      setLocationState('denied');
    }
  };

  const stepTitles = ['Welcome', 'Your intent', 'Interests', 'Your location'];

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* SKIP */}
      <View style={styles.headerRow}>
        <Text style={styles.brand}>NEARBY</Text>
        <TouchableOpacity onPress={() => finish()} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={styles.skip}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* PROGRESS */}
      <View style={styles.progressRow}>
        {STEPS.map((s) => (
          <View key={s} style={[styles.progressDot, (s === step || s < step) && styles.progressDotDone]} />
        ))}
        <Text style={styles.progressLabel}>{stepTitles[step]}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
          {/* ── STEP 0 — WELCOME ──────────────────────────────────────────── */}
          {step === 0 && (
            <>
              <View style={styles.heroBadge}>
                <Ionicons name="location" size={54} color={COLORS.primary} />
              </View>
              <Text style={styles.heroTitle}>
                Find the skill.{'\n'}Connect with the person.
              </Text>
              <Text style={styles.heroText}>
                NEARBY connects you with trusted, verified skilled professionals
                around you — plumbers, electricians, cleaners, tutors and more.
                You call, agree directly, and keep 100% of what you pay.
              </Text>
              <View style={styles.promiseRow}>
                {[
                  { icon: 'search-outline', label: 'Find nearby' },
                  { icon: 'call-outline', label: 'Talk directly' },
                  { icon: 'shield-checkmark-outline', label: 'Verified pros' },
                ].map((p) => (
                  <View key={p.label} style={styles.promisePill}>
                    <Ionicons name={p.icon as any} size={18} color={COLORS.primary} />
                    <Text style={styles.promiseLabel}>{p.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.heroFootnote}>
                No commission. No hidden fees. Just people ready to work.
              </Text>
            </>
          )}

          {/* ── STEP 1 — INTENT ───────────────────────────────────────────── */}
          {step === 1 && (
            <>
              <Text style={styles.stepQuestion}>What brings you to NEARBY?</Text>
              <Text style={styles.stepHint}>This shapes what you see first — you can do both later.</Text>
              {([
                {
                  role: 'client' as const,
                  icon: 'search-outline',
                  title: 'I need a skilled person',
                  body: 'Find and call nearby professionals for work I need done',
                },
                {
                  role: 'provider' as const,
                  icon: 'briefcase-outline',
                  title: 'I want to offer my skills',
                  body: 'Get discovered, receive calls, and win more jobs near me',
                },
                {
                  role: 'both' as const,
                  icon: 'swap-horizontal-outline',
                  title: 'Both',
                  body: 'Hire when I need it — and offer my own skills',
                },
              ]).map((opt) => (
                <TouchableOpacity
                  key={opt.role}
                  style={[styles.optionCard, intent === opt.role && styles.optionCardActive]}
                  onPress={() => {
                    setIntent(opt.role);
                    goNext();
                  }}
                  activeOpacity={0.85}
                >
                  <View style={styles.optionIcon}>
                    <Ionicons name={opt.icon as any} size={24} color={intent === opt.role ? COLORS.primary : COLORS.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionTitle, intent === opt.role && styles.optionTitleActive]}>
                      {opt.title}
                    </Text>
                    <Text style={styles.optionBody}>{opt.body}</Text>
                  </View>
                  {intent === opt.role && (
                    <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </>
          )}

          {/* ── STEP 2 — INTERESTS ────────────────────────────────────────── */}
          {step === 2 && (
            <>
              <Text style={styles.stepQuestion}>
                {intent === 'provider'
                  ? 'Which skills do you offer?'
                  : 'What do you need done sometimes?'}
              </Text>
              <Text style={styles.stepHint}>
                Pick a few — we'll show you the right people (or the right customers) first.
              </Text>
              {categoriesState === 'loading' ? (
                <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.xl }} />
              ) : categoriesState === 'error' ? (
                <Text style={styles.stepHint}>
                  Categories will load once you're online — you can pick these later in the app.
                </Text>
              ) : (
                <View style={styles.chipWrap}>
                  {categories.map((c) => {
                    const active = selected.has(c.id);
                    return (
                      <Chip
                        key={c.id}
                        label={c.name}
                        active={active}
                        onPress={() =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else next.add(c.id);
                            return next;
                          })
                        }
                      />
                    );
                  })}
                </View>
              )}
            </>
          )}

          {/* ── STEP 3 — LOCATION ─────────────────────────────────────────── */}
          {step === 3 && (
            <>
              <Text style={styles.stepQuestion}>Where are you based?</Text>
              <Text style={styles.stepHint}>
                We use your area to show providers actually near you. We never
                show your exact address to anyone.
              </Text>

              <Button
                label={locationState === 'located' ? `Using: ${resolvedArea}` : 'Use my current location'}
                leftIcon={<Ionicons name="navigate-outline" size={18} color={locationState === 'located' ? COLORS.successText : COLORS.white} />}
                onPress={useMyLocation}
                variant={locationState === 'located' ? 'outline' : 'primary'}
                fullWidth
                size="lg"
              />
              {locationState === 'locating' && (
                <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.sm }} />
              )}
              {locationState === 'denied' && (
                <Text style={styles.locationFallbackText}>
                  Location permission wasn't granted — type your area below instead.
                </Text>
              )}

              <View style={styles.manualRow}>
                <View style={styles.manualDivider} />
                <Text style={styles.manualText}>or type your area</Text>
                <View style={styles.manualDivider} />
              </View>

              <TextInput
                style={styles.manualInput}
                placeholder="e.g. Port Harcourt, GRA"
                placeholderTextColor={COLORS.textTertiary}
                value={area}
                onChangeText={(v) => {
                  setArea(v);
                  setResolvedArea(v.trim() || undefined);
                }}
              />
            </>
          )}
        </ScrollView>

      {/* FOOTER ACTIONS */}
      <View style={styles.footer}>
        {step === 0 ? (
          <Button label="Get started" onPress={goNext} fullWidth size="lg" />
        ) : step === 1 ? (
          <Button label={intent ? 'Continue' : 'Pick one to continue'} onPress={intent ? goNext : undefined} disabled={!intent} fullWidth size="lg" />
        ) : step === 2 ? (
          <Button label={selected.size > 0 ? `Continue (${selected.size} picked)` : 'I’ll pick later'} onPress={goNext} fullWidth size="lg" />
        ) : (
          <Button
            label="Enter NEARBY"
            onPress={() =>
              finish({ location: resolvedArea ? { label: resolvedArea } : undefined })
            }
            fullWidth
            size="lg"
          />
        )}
      </View>
    </SafeAreaView>
  );
}

interface Props {
  onDone: () => void;
}

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: SPACING.screenPadding,
      paddingTop: SPACING.sm,
    },
    brand: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.bold,
      color: COLORS.primary,
      letterSpacing: 2,
    },
    skip: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
      fontFamily: TYPOGRAPHY.fontFamily.medium,
      minHeight: 32,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: SPACING.screenPadding,
      paddingVertical: SPACING.md,
    },
    progressDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: COLORS.border,
    },
    progressDotDone: { backgroundColor: COLORS.primary, width: 20 },
    progressLabel: {
      marginLeft: SPACING.sm,
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.textTertiary,
    },
    content: {
      padding: SPACING.screenPadding,
      paddingBottom: SPACING.xl,
    },
    heroBadge: {
      width: 110,
      height: 110,
      borderRadius: 55,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginBottom: SPACING.xl,
    },
    heroTitle: {
      fontSize: TYPOGRAPHY.fontSize.xxl,
      fontWeight: TYPOGRAPHY.fontWeight.bold,
      color: COLORS.textPrimary,
      textAlign: 'center',
      lineHeight: 34,
    },
    heroText: {
      fontSize: TYPOGRAPHY.fontSize.md,
      color: COLORS.textSecondary,
      textAlign: 'center',
      lineHeight: 24,
      marginTop: SPACING.md,
    },
    promiseRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: SPACING.xl,
    },
    promisePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: 999,
    },
    promiseLabel: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      fontFamily: TYPOGRAPHY.fontFamily.medium,
      color: COLORS.primary,
    },
    heroFootnote: {
      marginTop: SPACING.xl,
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textTertiary,
      textAlign: 'center',
    },
    stepQuestion: {
      fontSize: TYPOGRAPHY.fontSize.xl,
      fontWeight: TYPOGRAPHY.fontWeight.bold,
      color: COLORS.textPrimary,
      textAlign: 'center',
    },
    stepHint: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginTop: SPACING.xs,
      marginBottom: SPACING.lg,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      padding: SPACING.md,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface,
      marginBottom: SPACING.md,
    },
    optionCardActive: {
      borderColor: COLORS.primary,
      backgroundColor: COLORS.primaryLight,
    },
    optionIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: COLORS.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionTitle: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontFamily: TYPOGRAPHY.fontFamily.medium,
      color: COLORS.textPrimary,
    },
    optionTitleActive: { color: COLORS.primary },
    optionBody: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
      lineHeight: 18,
      marginTop: 2,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    locationFallbackText: {
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.textTertiary,
      textAlign: 'center',
    },
    manualRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      marginTop: SPACING.lg,
    },
    manualDivider: { flex: 1, height: 1, backgroundColor: COLORS.border },
    manualText: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textTertiary },
    manualInput: {
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 12,
      backgroundColor: COLORS.inputBackground,
      minHeight: 48,
      paddingHorizontal: SPACING.md,
      color: COLORS.textPrimary,
      fontSize: TYPOGRAPHY.fontSize.md,
    },
    footer: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.lg,
    },
  });
