// =============================================================================
// FILE 5: src/components/service/ServiceCard.tsx  ← THE MOST IMPORTANT FILE
// =============================================================================
//
// THE MOST REUSED COMPONENT IN THE ENTIRE APP.
// Appears in: HomeScreen, SearchScreen, ProviderProfile.
//
// TWO VARIANTS:
//   • 'vertical'   — full card with image (default, used in vertical scroll lists)
//   • 'horizontal' — compact card (used in horizontal "featured" carousels)
//
// PERFORMANCE: Wrapped in React.memo() because it lives inside FlatList.
//
// WHAT TO STUDY HERE:
//   1. How component variants work (same component, two layouts)
//   2. Image loading with progressive blur placeholder
//   3. Price formatting for multiple African currencies
//   4. How navigation works FROM a reusable component

import React, { memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { PressableCard } from '@/components/common/PressableCard';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { HomeStackParamList } from '@/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { Service } from '../../types/service.types';
import { SmartImage } from '@/components/common/SmartImage';
import { Avatar } from '../common/Avatar';
import { RatingStars } from './RatingStars';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '../../constants/spacing';
import { TYPOGRAPHY } from '../../constants/typography';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type CardVariant = 'vertical' | 'horizontal';

interface ServiceCardProps {
  service: Service;
  variant?: CardVariant;
  onPress?: () => void;  // Optional override — default navigates to ServiceDetail
}

// ── PRICE FORMATTER ───────────────────────────────────────────────────────────
//
// Formats price for display: 5000 NGN → "NGN 5,000"
// Handles 'negotiable' case: returns "Negotiable"
// This logic belongs in formatters.ts, but included here for clarity

function formatPrice(price: number, currency: string, unit: Service['priceUnit']): string {
  if (unit === 'negotiable') return 'Negotiable';

  const formatted = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);

  if (unit === 'starting_from') return `From ${currency} ${formatted}`;

  const unitLabel = unit === 'hour' ? '/hr' : unit === 'day' ? '/day' : '';
  return `${currency} ${formatted}${unitLabel}`;
}

// ── THE COMPONENT ─────────────────────────────────────────────────────────────
//
// React.memo() is a Higher-Order Component (HOC) that wraps your component.
// It does a shallow comparison of props before re-rendering.
// If props haven't changed, the previous render result is reused.

export const ServiceCard = memo<ServiceCardProps>(({
  service,
  variant = 'vertical',
  onPress,
}) => {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      // Navigate to ServiceDetail, passing the service id as a route param
      navigation.navigate('ServiceDetail', { serviceId: service.id });
    }
  };

  if (variant === 'horizontal') {
    return <HorizontalCard service={service} onPress={handlePress} />;
  }

  return <VerticalCard service={service} onPress={handlePress} />;
});

ServiceCard.displayName = 'ServiceCard';

// ── VERTICAL CARD (full-width, image on top) ─────────────────────────────────

const VerticalCard: React.FC<{ service: Service; onPress: () => void }> = ({
  service,
  onPress,
}) => {
  const { colors: COLORS, isDark, cardStyle } = useAppTheme();
  const cardStyles = makeStyles(COLORS, isDark);

  // Neutral fallback when the backend hasn't given us the provider's name
  const providerDisplay = (() => {
    const name = [service.provider.firstName, service.provider.lastName]
      .map((p) => (p ?? '').trim())
      .filter(Boolean)
      .join(' ');
    return { name: name || 'Service provider' };
  })();

  return (
    <PressableCard style={[cardStyles.verticalContainer, cardStyle]} onPress={onPress}>
      {/* IMAGE SECTION */}
      <View style={cardStyles.imageWrapper}>
        <SmartImage
          uri={service.images[0]}
          style={cardStyles.verticalImage}
          fallbackIcon="image-outline"
        />

        {!service.isAvailable && (
          <View style={cardStyles.unavailableBadge}>
            <Text style={cardStyles.unavailableText}>Unavailable</Text>
          </View>
        )}

        {service.distance !== null && (
          <View style={cardStyles.distanceBadge}>
            <Ionicons name="location-outline" size={11} color={COLORS.white} />
            <Text style={cardStyles.distanceText}>
              {service.distance < 1
                ? `${Math.round(service.distance * 1000)}m`
                : `${service.distance.toFixed(1)}km`}
            </Text>
          </View>
        )}
      </View>

      {/* CONTENT SECTION */}
      <View style={cardStyles.verticalContent}>
        <View style={cardStyles.providerRow}>
          <Avatar
            uri={service.provider.avatar}
            name={providerDisplay.name}
            size="xs"
            showVerifiedBadge={service.provider.isVerified}
          />
          {providerDisplay.name ? (
            <Text style={cardStyles.providerName} numberOfLines={1}>
              {providerDisplay.name}
            </Text>
          ) : null}
          {service.provider.location ? (
            <Text style={cardStyles.location} numberOfLines={1}>
              · {service.provider.location}
            </Text>
          ) : null}
        </View>

        <Text style={cardStyles.title} numberOfLines={2}>
          {service.title}
        </Text>

        <View style={cardStyles.metaRow}>
          <RatingStars
            rating={service.rating}
            reviewCount={service.reviewCount}
            compact
            size={12}
          />
          <View style={cardStyles.pricePill}>
            <Text style={cardStyles.price}>
              {formatPrice(service.price, service.currency, service.priceUnit)}
            </Text>
          </View>
        </View>
      </View>
    </PressableCard>
  );
};

// ── HORIZONTAL CARD (fixed-width, for carousels) ─────────────────────────────

const HorizontalCard: React.FC<{ service: Service; onPress: () => void }> = ({
  service,
  onPress,
}) => {
  const { colors: COLORS, isDark, cardStyle } = useAppTheme();
  const cardStyles = makeStyles(COLORS, isDark);

  return (
    <PressableCard style={[cardStyles.horizontalContainer, cardStyle]} onPress={onPress}>
      <SmartImage
        uri={service.images[0]}
        style={cardStyles.horizontalImage}
        fallbackIcon="image-outline"
      />
      <View style={cardStyles.horizontalContent}>
        <Text style={cardStyles.title} numberOfLines={2}>
          {service.title}
        </Text>
        <RatingStars rating={service.rating} compact size={11} showCount={false} />
        <Text style={cardStyles.price} numberOfLines={1}>
          {formatPrice(service.price, service.currency, service.priceUnit)}
        </Text>
      </View>
    </PressableCard>
  );
};


// ── STYLES ────────────────────────────────────────────────────────────────────

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  // VERTICAL CARD
  verticalContainer: {
    borderRadius: SPACING.borderRadius.lg,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  imageWrapper: {
    position: 'relative',
  },
  verticalImage: {
    width: '100%',
    height: 180,
    backgroundColor: COLORS.border,
  },
  verticalContent: {
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  providerName: {
    fontSize: TYPOGRAPHY.fontSize.xs,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textSecondary,
    flex: 1,
  },
  location: {
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textTertiary,
  },
  title: {
    fontSize: TYPOGRAPHY.fontSize.md,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  pricePill: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: SPACING.borderRadius.full,
  },
  price: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.primary,
  },

  // BADGES (absolute positioned over image)
  unavailableBadge: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: SPACING.borderRadius.full,
  },
  unavailableText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.fontSize.xs,
  },
  distanceBadge: {
    position: 'absolute',
    bottom: SPACING.sm,
    left: SPACING.sm,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: SPACING.borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  distanceText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.fontSize.xs,
  },

  // HORIZONTAL CARD
  horizontalContainer: {
    width: SCREEN_WIDTH * 0.6,
    borderRadius: SPACING.borderRadius.lg,
    overflow: 'hidden',
    marginRight: SPACING.md,
  },
  horizontalImage: {
    width: '100%',
    height: 120,
    backgroundColor: COLORS.border,
  },
  horizontalContent: {
    padding: SPACING.sm,
    gap: 4,
  },
});
