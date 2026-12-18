// src/screens/provider/ProviderHomeScreen.tsx
// The provider's home. Per product docs the provider journey is: profile →
// skills → subscription → visible → receive calls/jobs. This hub summarises
// all of it at a glance: availability switch, live job counts, quick actions,
// and the newest incoming requests — everything one tap from here.

import React from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import type { ProviderStackParamList } from '@/navigation/AppNavigator';
import { useIncomingBookings } from '@/hooks/useProviderBookings';
import { useMyServices } from '@/hooks/useProviderServices';
import { providerService } from '@/service/providerService';
import { ScreenHeader } from '@/components/common';
import { ErrorState } from '@/components/common/StateView';
import { StatusBadge } from '@/components/booking/StatusBadge';
import { useIsOnline } from '@/hooks/useIsOnline';
import { useAuthStore } from '@/store/authStore';
import { useQuery } from '@tanstack/react-query';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { FLOATING_TAB_BAR_INSET } from '@/constants/layout';
import { TYPOGRAPHY } from '@/constants/typography';

type NavProp = NativeStackNavigationProp<ProviderStackParamList, 'ProviderHome'>;

export default function ProviderHomeScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const navigation = useNavigation<NavProp>();
  const user = useAuthStore((s) => s.user);

  const { bookings, isLoading: bookingsLoading, isError, refetch, isRefreshing } = useIncomingBookings();
  const { data: myServicesData, isLoading: servicesLoading } = useMyServices();
  const { data: statusData } = useProviderStatusLite();
  const isOnline = useIsOnline();

  const myServices = Array.isArray(myServicesData) ? myServicesData : [];

  const pending = bookings.filter((b) => b.status === 'pending');
  const active = bookings.filter((b) => ['accepted', 'in_progress'].includes(b.status));
  const completed = bookings.filter((b) => b.status === 'completed');
  const activeServices = myServices.filter((s) => s.isActive);
  const providerStatus = statusData?.profile?.subscriptionStatus;
  const isAvailableNow = statusData?.profile?.isAvailableNow ?? false;

  const stats = [
    { icon: 'hourglass-outline', value: pending.length, label: 'New requests' },
    { icon: 'construct-outline', value: active.length, label: 'In progress' },
    { icon: 'checkmark-circle-outline', value: completed.length, label: 'Completed' },
    { icon: 'grid-outline', value: `${activeServices.length}/${myServices.length}`, label: 'Services live' },
  ];

  const quickActions = [
    { icon: 'briefcase-outline', label: 'My Services', href: 'ProviderServices' as const },
    { icon: 'time-outline', label: 'Availability', href: 'ProviderAvailability' as const },
    { icon: 'diamond-outline', label: 'Subscription', href: null, soon: true },
  ];

  if (isError && bookings.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="Provider Hub" large />
        <ErrorState onRetry={() => refetch()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Provider Hub" large />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => { refetch(); }}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* GREETING + STATUS */}
        <View style={styles.hero}>
          <View>
            <Text style={styles.heroHi}>Welcome back{user?.firstName ? `, ${user.firstName}` : ''}</Text>
            <View style={styles.statusRow}>
              <View style={[styles.statusDot, { backgroundColor: isAvailableNow ? COLORS.success : COLORS.textTertiary }]} />
              <Text style={styles.statusText}>
                {isAvailableNow ? 'Available now' : 'Unavailable'}
                {providerStatus ? ` · ${humanize(providerStatus)}` : ''}
              </Text>
            </View>
          </View>
        </View>

        {/* STATS */}
        <View style={styles.statsRow}>
          {stats.map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Ionicons name={s.icon as any} size={18} color={COLORS.primary} />
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* QUICK ACTIONS */}
        <View style={styles.quickRow}>
          {quickActions.map((a) => (
            <TouchableOpacity
              key={a.label}
              style={styles.quickCard}
              onPress={() => (a.soon
                ? undefined
                : navigation.navigate(a.href as 'ProviderServices' | 'ProviderAvailability'))}
              activeOpacity={0.85}
            >
              <Ionicons name={a.icon as any} size={22} color={COLORS.primary} />
              <Text style={styles.quickLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* NEW REQUESTS */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>New requests</Text>
          <TouchableOpacity onPress={() => navigation.navigate('ProviderBookings')}>
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
        </View>

        {bookingsLoading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
        ) : pending.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={22} color={COLORS.textTertiary} />
            <Text style={styles.emptyText}>No new requests right now — stay available so clients can find you.</Text>
          </View>
        ) : (
          pending.slice(0, 3).map((b) => (
            <TouchableOpacity
              key={b.id}
              style={styles.requestCard}
              onPress={() => navigation.navigate('ProviderBookingDetail', { bookingId: b.id })}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.requestTitle} numberOfLines={1}>{b.title}</Text>
                <Text style={styles.requestMeta}>
                  {b.scheduledDate} · {b.scheduledTime}
                  {b.isRemote ? ' · Remote' : ''}
                </Text>
              </View>
              <Text style={styles.requestPrice}>
                {b.currency} {b.quotedPrice?.toLocaleString?.() ?? ''}
              </Text>
              <StatusBadge status={b.status} />
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
      <View style={{ height: 0 }} />
    </SafeAreaView>
  );
}

function humanize(s: string) {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Light reads so the hub doesn't fight the detail screens' caches
function useProviderStatusLite() {
  return useQuery({
    queryKey: ['provider-status-lite'],
    queryFn: () => providerService.getMyProviderProfile(),
    staleTime: 60 * 1000,
  });
}

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.screenPadding, paddingBottom: FLOATING_TAB_BAR_INSET },
    hero: {
      backgroundColor: COLORS.primaryLight,
      borderRadius: 20,
      padding: SPACING.lg,
      marginBottom: SPACING.md,
    },
    heroHi: {
      fontSize: TYPOGRAPHY.fontSize.lg,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusText: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary },
    statsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    statCard: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      padding: SPACING.sm,
      backgroundColor: COLORS.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.divider,
    },
    statValue: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    statLabel: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textTertiary, textAlign: 'center' },
    quickRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    quickCard: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
      padding: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.divider,
      minHeight: 76,
      justifyContent: 'center',
    },
    quickLabel: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textPrimary },
    sectionHead: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.sm,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    seeAll: { color: COLORS.primary, fontSize: TYPOGRAPHY.fontSize.sm },
    spinner: { paddingVertical: SPACING.xl },
    emptyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      padding: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.divider,
    },
    emptyText: { flex: 1, fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, lineHeight: 18 },
    requestCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.divider,
      marginBottom: SPACING.sm,
    },
    requestTitle: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    requestMeta: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textSecondary, marginTop: 2 },
    requestPrice: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.primary,
    },
  });
