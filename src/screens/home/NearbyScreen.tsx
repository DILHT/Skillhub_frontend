// src/screens/home/NearbyScreen.tsx
// NEARBY's core loop, step 1: discovery. Provider-first (not service-listing)
// cards per the product docs: photo, name, headline, rating, verified badge,
// jobs completed, availability. List-first — the map view renders once the
// backend sets its Google Maps key (see docs/BACKEND-FIXES.md #2).
//
// Personalisation: the area label and interests picked during onboarding seed
// the header and (once the backend adds geo search) the nearby ordering.

import React, { useMemo, useState } from 'react';
import {
  View, Text, FlatList, ScrollView, TextInput, TouchableOpacity,
  StyleSheet, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { HomeStackParamList } from '@/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { useProviderSearch, useProviderUserCard } from '@/hooks/useDiscovery';
import type { ProviderDiscoveryProfile } from '@/service/providerService';
import { readOnboardingPrefs } from '@/utils/onboardingPrefs';
import { Avatar } from '@/components/common/Avatar';
import { Chip, ScreenHeader } from '@/components/common';
import { EmptyState, ErrorState } from '@/components/common/StateView';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { FLOATING_TAB_BAR_INSET } from '@/constants/layout';
import { TYPOGRAPHY } from '@/constants/typography';

type NavProp = NativeStackNavigationProp<HomeStackParamList, 'Home'>;

export default function NearbyScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const navigation = useNavigation<NavProp>();

  const [searchText, setSearchText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [areaLabel, setAreaLabel] = useState<string | undefined>(undefined);

  // Area label from onboarding (or updated later) — display only until geo
  // search lands backend-side.
  React.useEffect(() => {
    readOnboardingPrefs().then((p) => {
      if (p.location?.label) setAreaLabel(p.location.label);
    });
  }, []);

  // 400ms debounce on the name search
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  const filters = useMemo(
    () => ({
      query: debouncedQuery || undefined,
      isAvailableNow: availableOnly || undefined,
      badgeVerified: verifiedOnly || undefined,
    }),
    [debouncedQuery, availableOnly, verifiedOnly]
  );

  const {
    profiles, hasMore, isLoadingMore, isLoading, isRefreshing,
    isError, error, refetch, loadMore,
  } = useProviderSearch(filters);

  const renderItem = ({ item }: { item: ProviderDiscoveryProfile }) => (
    <ProviderCard
      profile={item}
      COLORS={COLORS}
      onPress={() => navigation.navigate('ProviderProfile', { providerId: item.id })}
    />
  );

  const showSkeleton = isLoading;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Nearby"
        large
        rightElement={
          <TouchableOpacity
            onPress={() => navigation.navigate('ServiceBrowse')}
            accessibilityRole="button"
            accessibilityLabel="Browse all services"
          >
            <Ionicons name="apps-outline" size={22} color={COLORS.primary} />
          </TouchableOpacity>
        }
      />

      {/* AREA LINE (from onboarding; map/geo lands when the backend adds it) */}
      <Text style={styles.areaLine} numberOfLines={1}>
        {areaLabel ? `Around ${areaLabel}` : 'Skilled people around you'}
      </Text>

      {/* SEARCH */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color={COLORS.textTertiary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or skill"
          placeholderTextColor={COLORS.textTertiary}
          value={searchText}
          onChangeText={setSearchText}
          returnKeyType="search"
        />
        {searchText !== '' && (
          <TouchableOpacity onPress={() => setSearchText('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={COLORS.textTertiary} />
          </TouchableOpacity>
        )}
      </View>

      {/* FILTER CHIPS */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsRow}
      >
        <Chip
          label="Available now"
          icon="flash-outline"
          active={availableOnly}
          onPress={() => setAvailableOnly((v) => !v)}
        />
        <Chip
          label="Verified"
          icon="shield-checkmark-outline"
          active={verifiedOnly}
          onPress={() => setVerifiedOnly((v) => !v)}
        />
      </ScrollView>

      {/* RESULTS */}
      {isError ? (
        <ErrorState
          title="Couldn't load providers"
          message={error?.message ?? 'Please check your connection and try again.'}
          onRetry={() => refetch()}
        />
      ) : showSkeleton ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : profiles.length === 0 ? (
        <ScrollView
          style={styles.stateWrap}
          contentContainerStyle={styles.stateContentWrap}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { refetch(); }} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        >
          <EmptyState
            icon="people-outline"
            title="No providers found"
            message="Try clearing the filters. Our provider network grows every day."
          />
        </ScrollView>
      ) : (
        <FlatList
          data={profiles}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onEndReached={() => {
            if (hasMore && !isLoadingMore) loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            hasMore ? (
              <ActivityIndicator color={COLORS.primary} style={styles.footerSpinner} />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => { refetch(); }}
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

// One provider card — enriches name/photo from the public user endpoint
function ProviderCard({
  profile,
  COLORS,
  onPress,
}: {
  profile: ProviderDiscoveryProfile;
  COLORS: AppColors;
  onPress: () => void;
}) {
  const styles = makeStyles(COLORS, false);
  const { data: user } = useProviderUserCard(profile.userId);
  const name =
    user?.fullName || user?.displayName || 'Provider';
  const rating = profile.averageRating?.toFixed(1) ?? '—';

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      <Avatar uri={user?.avatarUrl ?? null} name={name} size="lg" showVerifiedBadge={profile.badgeVerified} />
      <View style={{ flex: 1 }}>
        <Text style={styles.cardName} numberOfLines={1}>{name}</Text>
        {profile.headline ? (
          <Text style={styles.cardHeadline} numberOfLines={1}>{profile.headline}</Text>
        ) : null}
        <View style={styles.cardMetaRow}>
          <Ionicons name="star" size={13} color="#F5A623" />
          <Text style={styles.cardMetaText}>{rating} ({profile.totalReviews ?? 0})</Text>
          <Ionicons name="checkmark-done-outline" size={13} color={COLORS.successText} />
          <Text style={styles.cardMetaText}>{profile.totalJobsCompleted ?? 0} jobs</Text>
          {profile.responseTimeMinutes ? (
            <Text style={styles.cardMetaText}>· replies ~{profile.responseTimeMinutes}m</Text>
          ) : null}
        </View>
      </View>
      {profile.isAvailableNow ? (
        <View style={styles.availablePill}>
          <Text style={styles.availableText}>Available</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    areaLine: {
      paddingHorizontal: SPACING.screenPadding,
      paddingBottom: SPACING.xs,
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginHorizontal: SPACING.screenPadding,
      paddingVertical: SPACING.xs,
      paddingHorizontal: SPACING.md,
      backgroundColor: COLORS.inputBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.border,
      minHeight: 48,
    },
    searchInput: { flex: 1, fontSize: TYPOGRAPHY.fontSize.md, color: COLORS.textPrimary },
    chipsScroll: { flexGrow: 0, flexShrink: 0 },
    chipsRow: {
      paddingHorizontal: SPACING.screenPadding,
      paddingVertical: SPACING.sm,
      gap: SPACING.sm,
      alignItems: 'center',
    },
    listContent: {
      padding: SPACING.screenPadding,
      paddingBottom: FLOATING_TAB_BAR_INSET,
      gap: SPACING.md,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      padding: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.divider,
    },
    cardName: {
      fontSize: TYPOGRAPHY.fontSize.md,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    cardHeadline: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, marginTop: 2 },
    cardMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 4,
      flexWrap: 'wrap',
    },
    cardMetaText: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textSecondary },
    availablePill: {
      backgroundColor: COLORS.successBg,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
      borderRadius: 999,
    },
    availableText: {
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.successText,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
    },
    footerSpinner: { paddingVertical: SPACING.md },
    centerState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    stateWrap: { flex: 1, backgroundColor: COLORS.background },
    stateContentWrap: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: SPACING.screenPadding,
      paddingBottom: FLOATING_TAB_BAR_INSET,
    },
  });
