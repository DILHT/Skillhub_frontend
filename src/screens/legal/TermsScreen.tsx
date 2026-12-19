// src/screens/legal/TermsScreen.tsx
// In-app NEARBY Terms & Conditions (full launch-version document). Reachable
// from: the register checkbox, Settings → Privacy & Legal, and the profile
// link row. Registered in both AuthStack (pre-login) and ProfileStack.

import React from 'react';
import { Text, View, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/common';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import {
  TERMS_EFFECTIVE_NOTE,
  TERMS_INTRO,
  TERMS_INTRO_TEXT,
  TERMS_SECTIONS,
} from '@/data/termsContent';

export default function TermsScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Terms & Conditions" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.effectiveNote}>{TERMS_EFFECTIVE_NOTE}</Text>

        <Text style={styles.introHeading}>{TERMS_INTRO}</Text>
        <Text style={styles.body}>{TERMS_INTRO_TEXT}</Text>

        {TERMS_SECTIONS.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text style={styles.sectionHeading}>{section.heading}</Text>
            {section.paragraphs.map((paragraph, i) => (
              <Text key={i} style={styles.body}>
                {paragraph}
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.footer}>SoftTech App Innovations Venture — NEARBY</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (COLORS: AppColors, _isDark: boolean) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    content: {
      padding: SPACING.screenPadding,
      paddingBottom: SPACING.xxl,
    },
    effectiveNote: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textTertiary,
      marginBottom: SPACING.lg,
    },
    introHeading: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
      marginBottom: SPACING.xs,
    },
    section: { marginTop: SPACING.lg, gap: SPACING.xs },
    sectionHeading: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    body: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
      lineHeight: 22,
    },
    footer: {
      marginTop: SPACING.xl,
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.textTertiary,
      textAlign: 'center',
    },
  });
