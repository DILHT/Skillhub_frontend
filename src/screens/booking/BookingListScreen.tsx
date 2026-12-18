// src/screens/booking/BookingListScreen.tsx
// The Bookings tab is role-aware:
//   client   → "My Bookings" (GET /bookings/my) with All/Pending/… chips
//   provider → "Incoming Bookings" (GET /bookings/provider/incoming) with chips
//   both     → a segmented toggle on top to switch between the two views,
//              each keeping its own selected filter chip.
// Filter chips mirror the backend's BookingStatus enum and are applied
// SERVER-SIDE (?status=) — the lists are server-paginated, so a purely
// client-side filter could show an empty view while matching rows still sat
// on an unloaded page.

import React, { useState } from 'react';
import {
  View, FlatList, ScrollView,
  StyleSheet, RefreshControl, ActivityIndicator, Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type {
  BookingStackParamList,
  ProviderStackParamList,
  TabScreenNavigationProp,
} from '@/navigation/AppNavigator';
import { useMyBookings, useUpgradeToBoth } from '@/hooks/useBooking';
import { useIncomingBookings } from '@/hooks/useProviderBookings';
import type { ProviderBookingDto, ProviderBookingStatus } from '@/service/providerService';
import { useAuthStore } from '@/store/authStore';
import { BookingCard } from '@/components/booking/BookingCard';
import { StatusBadge } from '@/components/booking/StatusBadge';
import { Skeleton } from '@/components/common/Skeleton';
import { Button, Card, Chip, ScreenHeader } from '@/components/common';
import { Ionicons } from '@expo/vector-icons';
import { ErrorState, EmptyState } from '@/components/common/StateView';
import { Booking, BookingStatus } from '@/types/booking.types';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { FLOATING_TAB_BAR_INSET } from '@/constants/layout';
import { TYPOGRAPHY } from '@/constants/typography';

// One chip row shared by both views — these are the backend's BookingStatus
// values (lowercase), which is exactly what both list endpoints accept as
// their ?status= filter. 'rejected' is deliberately absent: the frontend
// normalises that legacy name to 'declined' wherever it renders.
type StatusFilter = { label: string; value: BookingStatus | undefined };

const STATUS_FILTERS: StatusFilter[] = [
  { label: 'All', value: undefined },
  { label: 'Pending', value: 'pending' },
  { label: 'Accepted', value: 'accepted' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Declined', value: 'declined' },
  { label: 'Disputed', value: 'disputed' },
];

type BookingsView = 'mine' | 'incoming';

export default function BookingListScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const navigation = useNavigation<
    TabScreenNavigationProp<BookingStackParamList, 'BookingList'>
  >();

  const role = useAuthStore((s) => s.role);
  const isProviderOnly = role === 'provider';
  const isDual = role === 'both';
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Everyone lands on "My Bookings". Provider-only accounts get a dedicated
  // panel below (their incoming list lives in the Provider tab — showing the
  // same list on both tabs is redundant), with the dual-role upgrade option.
  const [view, setView] = useState<BookingsView>('mine');
  // Each view remembers its own selected chip
  const [clientFilter, setClientFilter] = useState<BookingStatus | undefined>(undefined);
  const [providerFilter, setProviderFilter] = useState<ProviderBookingStatus | undefined>(undefined);

  const showMine = view === 'mine';
  const showIncoming = view === 'incoming';

  // Both hooks are declared unconditionally (rules of hooks), but only the
  // visible view is allowed to fetch — and never the client list for a
  // provider-only account (the backend 403s it).
  const mine = useMyBookings(clientFilter, { enabled: showMine && !isProviderOnly });
  const incoming = useIncomingBookings(providerFilter, { enabled: showIncoming });

  const showSkeleton = showMine ? mine.isLoading : incoming.isLoading;
  const isError = showMine ? mine.isError : incoming.isError;
  const listError = (showMine ? mine.error : incoming.error) as { message?: string } | null;
  const refetch = showMine ? mine.refetch : incoming.refetch;
  const upgradeToBoth = useUpgradeToBoth();
  const hasMore = showMine ? mine.hasMore : incoming.hasMore;
  const isLoadingMore = showMine ? mine.isLoadingMore : incoming.isLoadingMore;
  const loadMore = showMine ? mine.loadMore : incoming.loadMore;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      // Only refresh the active side; the other side refetches when it becomes
      // visible (its staleTime will have elapsed) rather than doubling requests.
      if (showMine) await mine.refetch();
      else await incoming.refetch();
    } finally {
      setIsRefreshing(false);
    }
  };

  // Count pending from the fetched incoming pages so the chip badge is
  // always visible on the All filter
  const pendingBadgeCount =
    showIncoming && providerFilter === undefined
      ? incoming.bookings.filter((b) => b.status === 'pending').length
      : 0;

  const openDetail = (bookingId: string) => {
    if (showMine) {
      navigation.navigate('BookingDetail', { bookingId });
    } else {
      // The provider detail screen lives in the Provider stack's navigator but
      // must open from the Bookings tab too — cross-tab navigate is legal.
      navigation.navigate('ProviderTab', {
        screen: 'ProviderBookingDetail',
        params: { bookingId },
      });
    }
  };

  const title = showMine
    ? isDual
      ? 'Bookings'
      : 'My Bookings'
    : 'Incoming Bookings';

  const activeFilterValue = showMine ? clientFilter : providerFilter;
  // A single FlatList renders whichever view is active
  const listItems: (Booking | ProviderBookingDto)[] = showMine
    ? mine.bookings
    : incoming.bookings;

  // Provider-only accounts: the Bookings tab would duplicate the Provider
  // tab's incoming list, so this tab explains the split and offers the
  // jump across (plus the dual-role upgrade for booking as a client).
  if (isProviderOnly) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="My Bookings" large />
        <View style={styles.providerPanel}>
          <Ionicons name="briefcase-outline" size={48} color={COLORS.textTertiary} />
          <Text style={styles.panelTitle}>Bookings from your clients</Text>
          <Text style={styles.panelText}>
            Requests your clients make land in the Provider tab. This tab is for
            bookings you make as a customer — switch this account to a dual
            role (client + provider) to hire people too.
          </Text>
          <Button
            label="Open Provider Bookings"
            onPress={() => navigation.navigate('ProviderTab', { screen: 'ProviderBookings' })}
            fullWidth
            size="md"
          />
          <Button
            label="Book & Hire Too (dual role)"
            variant="outline"
            onPress={() => upgradeToBoth.mutate()}
            isLoading={upgradeToBoth.isPending}
            fullWidth
            size="md"
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* HEADER */}
      <ScreenHeader title={title} large />

      {/* VIEW TOGGLE — dual-role accounts only */}
      {isDual && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.tabsScroll, styles.toggleScroll]}
          contentContainerStyle={styles.tabsRow}
        >
          <Chip
            label="My Bookings"
            icon="calendar-outline"
            active={view === 'mine'}
            onPress={() => setView('mine')}
          />
          <Chip
            label="Incoming"
            icon="arrow-down-circle-outline"
            active={view === 'incoming'}
            onPress={() => setView('incoming')}
          />
        </ScrollView>
      )}

      {/* STATUS FILTER CHIPS — backend statuses, server-side ?status= */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        {STATUS_FILTERS.map((tab) => {
          const active = activeFilterValue === tab.value;
          const showBadge =
            !showMine &&
            tab.value === 'pending' &&
            activeFilterValue == null &&
            pendingBadgeCount > 0;
          return (
            <Chip
              key={tab.label}
              label={tab.label}
              active={active}
              count={showBadge ? pendingBadgeCount : undefined}
              onPress={() => {
                if (showMine) setClientFilter(tab.value);
                else setProviderFilter(tab.value as ProviderBookingStatus);
              }}
            />
          );
        })}
      </ScrollView>

      {/* Error / loading / empty states share a refresh-enabled wrapper:
          a bare View gives Android's pull gesture nothing to grab. */}
      {isError || showSkeleton ? (
        <ScrollView
          style={styles.stateWrap}
          contentContainerStyle={styles.stateContentWrap}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          {isError ? (
            <ErrorState
              // The interceptor already distinguishes server (500) from network
              // failures in error.message — show it instead of a fixed generic.
              title="Couldn't load your bookings"
              message={listError?.message ?? 'Something went wrong. Please try again.'}
              onRetry={() => refetch()}
            />
          ) : (
            <>
              {[1, 2, 3].map((n) => (
                <View key={n} style={styles.skeletonCard}>
                  <Skeleton height={80} borderRadius={SPACING.borderRadius.lg} />
                </View>
              ))}
            </>
          )}
        </ScrollView>
      ) : (showMine ? mine.bookings : incoming.bookings).length === 0 ? (
        <ScrollView
          style={styles.stateWrap}
          contentContainerStyle={styles.stateContentWrap}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          <EmptyState
            icon="calendar-outline"
            title={showMine ? 'No bookings yet' : 'No incoming bookings'}
            message={
              showMine
                ? activeFilterValue
                  ? `No ${activeFilterValue.replace('_', ' ')} bookings yet. Browse services to make one.`
                  : 'Browse services and book your first appointment'
                : 'When clients book your services, they will show up here'
            }
            actionLabel={showMine && !activeFilterValue ? 'Browse Services' : undefined}
            onAction={() => navigation.navigate('HomeTab', { screen: 'ServiceBrowse' })}
          />
        </ScrollView>
      ) : (
        <FlatList
          key={view}
          data={listItems}
          keyExtractor={(item) => item.id}
          onEndReached={() => {
            if (hasMore && !isLoadingMore) loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            hasMore || isLoadingMore ? (
              <View style={styles.footerSpinner}>
                <ActivityIndicator color={COLORS.primary} size="small" />
              </View>
            ) : undefined
          }
          renderItem={({ item }) =>
            showMine ? (
              <BookingCard
                booking={item as Booking}
                onPress={() => openDetail(item.id)}
              />
            ) : (
              <IncomingBookingCard
                booking={item as ProviderBookingDto}
                COLORS={COLORS}
                onPress={() => openDetail(item.id)}
              />
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

// Compact incoming-booking card for the Bookings tab — mirrors the
// Provider tab's card: title/status on top, date · time (· Remote), price.
function IncomingBookingCard({
  booking,
  COLORS,
  onPress,
}: {
  booking: ProviderBookingDto;
  COLORS: AppColors;
  onPress: () => void;
}) {
  return (
    <Card gap={SPACING.xs} onPress={onPress}>
      <View style={cardStyles.cardTop}>
        <Text style={[cardStyles.cardTitle, { color: COLORS.textPrimary }]} numberOfLines={2}>
          {booking.title}
        </Text>
        <StatusBadge status={booking.status as BookingStatus} />
      </View>
      <Text style={[cardStyles.cardMeta, { color: COLORS.textSecondary }]}>
        {booking.scheduledDate}  ·  {booking.scheduledTime}
        {booking.isRemote ? '  ·  Remote' : ''}
      </Text>
      {booking.quotedPrice != null && (
        <Text style={[cardStyles.cardPrice, { color: COLORS.primary }]}>
          {booking.currency} {booking.quotedPrice.toLocaleString()}
        </Text>
      )}
    </Card>
  );
}

const cardStyles = StyleSheet.create({
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: TYPOGRAPHY.fontSize.md,
    fontWeight: TYPOGRAPHY.fontWeight.semibold,
  },
  cardMeta: { fontSize: TYPOGRAPHY.fontSize.sm },
  cardPrice: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    fontWeight: TYPOGRAPHY.fontWeight.semibold,
  },
});

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  providerPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  panelTitle: {
    fontSize: TYPOGRAPHY.fontSize.lg,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  panelText: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  toggleScroll: { flexGrow: 0, flexShrink: 0 },
  tabsScroll: { flexGrow: 0, flexShrink: 0, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  tabsRow: {
    alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.screenPadding, paddingBottom: SPACING.md,
  },
  stateWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  stateContentWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SPACING.screenPadding,
    paddingBottom: FLOATING_TAB_BAR_INSET,
  },
  skeletonCard: { marginBottom: SPACING.md },
  listContent: { padding: SPACING.screenPadding, paddingBottom: FLOATING_TAB_BAR_INSET, flexGrow: 1 },
  footerSpinner: { paddingVertical: SPACING.md },
});
