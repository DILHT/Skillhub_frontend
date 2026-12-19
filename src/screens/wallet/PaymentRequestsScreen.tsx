// src/screens/wallet/PaymentRequestsScreen.tsx
// Deposit & withdrawal REQUESTS — with their true backend states.
// A request is PENDING until an admin processes it; money moves only when a
// request becomes COMPLETED (Wallet balance updates then, never at submit time).

import React from 'react';
import {
  View, Text, FlatList, ActivityIndicator,
  StyleSheet, RefreshControl, Alert, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import type {
  WalletStackParamList, AppTabParamList,
} from '@/navigation/AppNavigator';
import { walletService } from '@/service/walletService';
import { invalidateWallet } from '@/hooks/useWallet';
import { PaymentRequest, PaymentRequestStatus } from '@/types/wallet.types';
import { Button, EmptyState, ErrorState, LoadingState, ScreenHeader } from '@/components/common';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { FLOATING_TAB_BAR_INSET } from '@/constants/layout';
import { TYPOGRAPHY } from '@/constants/typography';

const PAGE_SIZE = 20;

// pending → user can cancel; processing/completed/failed/cancelled → view only
const CAN_CANCEL: PaymentRequestStatus[] = ['pending'];

function statusTone(status: PaymentRequestStatus, COLORS: AppColors): { color: string; bg: string } {
  switch (status) {
    case 'completed': return { color: COLORS.successText, bg: COLORS.successBg };
    case 'failed':    return { color: COLORS.danger, bg: COLORS.errorBg };
    case 'processing': return { color: COLORS.primary, bg: COLORS.primaryLight };
    case 'cancelled': return { color: COLORS.textTertiary, bg: COLORS.border };
    case 'pending':
    default:          return { color: COLORS.warningText, bg: COLORS.border };
  }
}

export default function PaymentRequestsScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const queryClient = useQueryClient();
  const navigation = useNavigation<
    CompositeNavigationProp<
      NativeStackNavigationProp<WalletStackParamList, 'PaymentRequests'>,
      BottomTabNavigationProp<AppTabParamList>
    >
  >();

  const query = useInfiniteQuery({
    queryKey: ['payment-requests'],
    queryFn: ({ pageParam }) => walletService.getPaymentRequests({ limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    staleTime: 30 * 1000,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.requests.length === 0) return undefined;
      const fetched = allPages.reduce((n, p) => n + p.requests.length, 0);
      return fetched < lastPage.total ? fetched : undefined;
    },
  });

  const requests = query.data ? query.data.pages.flatMap((p) => p.requests) : [];

  const handleCancel = (req: PaymentRequest) => {
    Alert.alert(
      'Cancel Request',
      `Cancel this ${req.type === 'deposit' ? 'top-up' : 'withdrawal'} of ${req.currency} ${req.amount.toLocaleString()}?`,
      [
        { text: 'Keep Request', style: 'cancel' },
        {
          text: 'Cancel Request',
          style: 'destructive',
          onPress: async () => {
            try {
              await walletService.cancelPaymentRequest(req.id);
              // The wallet ledger is unaffected by a cancelled request, but a
              // completed sibling request's effects show here too — cheap to refresh both.
              queryClient.invalidateQueries({ queryKey: ['payment-requests'] });
            } catch (e: any) {
              Alert.alert(
                "Couldn't cancel",
                e?.message ?? 'Please try again in a moment.'
              );
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: PaymentRequest }) => {
    const tone = statusTone(item.status, COLORS);
    const isDeposit = item.type === 'deposit';
    return (
      <View style={styles.row}>
        <View style={styles.left}>
          <View style={[styles.iconBox, { backgroundColor: isDeposit ? COLORS.successBg : COLORS.errorBg }]}>
            <Ionicons
              name={isDeposit ? 'arrow-down-outline' : 'arrow-up-outline'}
              size={20}
              color={isDeposit ? COLORS.successText : COLORS.danger}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>
              {isDeposit ? 'Top-up request' : 'Withdrawal request'}
            </Text>
            <Text style={styles.rowMeta}>
              {new Date(item.createdAt).toLocaleDateString('en-NG', {
                day: 'numeric', month: 'short', year: 'numeric',
              })}
              {item.gateway ? `  ·  ${item.gateway}` : ''}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={[styles.rowAmount, { color: isDeposit ? COLORS.success : COLORS.textPrimary }]}>
            {isDeposit ? '+' : '-'} {item.currency} {item.amount.toLocaleString()}
          </Text>
          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
            <Text style={[styles.statusText, { color: tone.color }]}>
              {item.status === 'pending' ? 'Awaiting approval' : item.status}
            </Text>
          </View>
          {CAN_CANCEL.includes(item.status) && (
            <TouchableOpacity
              style={styles.cancelBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => handleCancel(item)}
            >
              <Text style={[styles.cancelText, { color: COLORS.danger }]}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Top-up & Withdrawal Requests" onBack={() => navigation.goBack()} />

      <View style={styles.notice}>
        <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
        <Text style={styles.noticeText}>
          Requests are reviewed before your balance changes. Completed deposits and withdrawals appear in your transaction history.
        </Text>
      </View>

      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon="swap-vertical-outline"
          title="No requests yet"
          message="Top-ups and withdrawals you request will be listed here."
          actionLabel="Top Up Wallet"
          onAction={() => navigation.navigate('TopUp')}
        />
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            query.hasNextPage ? (
              <ActivityIndicator color={COLORS.primary} style={{ paddingVertical: SPACING.md }} />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isLoading}
              onRefresh={() => {
                query.refetch();
                // A request may have completed — refresh the balance too
                invalidateWallet(queryClient);
              }}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
      <View style={{ height: FLOATING_TAB_BAR_INSET }} />
    </SafeAreaView>
  );
}

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  notice: {
    flexDirection: 'row',
    gap: SPACING.sm,
    margin: SPACING.screenPadding,
    marginBottom: 0,
    padding: SPACING.md,
    backgroundColor: COLORS.primaryLight,
    borderRadius: SPACING.borderRadius.md,
    alignItems: 'flex-start',
  },
  noticeText: {
    flex: 1,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  listContent: {
    padding: SPACING.screenPadding,
    paddingBottom: SPACING.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: SPACING.borderRadius.lg,
    borderWidth: 1,
    borderColor: COLORS.divider,
    marginBottom: SPACING.md,
  },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  iconBox: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: {
    fontSize: TYPOGRAPHY.fontSize.md,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textPrimary,
  },
  rowMeta: {
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textTertiary,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  rowAmount: {
    fontSize: TYPOGRAPHY.fontSize.md,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
  },
  statusPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: SPACING.borderRadius.full,
  },
  statusText: {
    fontSize: TYPOGRAPHY.fontSize.xs,
    textTransform: 'capitalize',
  },
  cancelBtn: { paddingVertical: 2 },
  cancelText: {
    fontSize: TYPOGRAPHY.fontSize.xs,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
  },
});
