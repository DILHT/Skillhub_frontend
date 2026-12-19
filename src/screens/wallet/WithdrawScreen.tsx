// src/screens/wallet/WithdrawScreen.tsx
// Withdrawal request. Mirrors TopUpScreen but gated on KYC: the backend's
// admin payout process needs a verified identity, so an unverified account
// gets a clear gate to the KYC flow instead of a dead alert.

import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  WalletStackParamList, ProfileStackParamList, AppTabParamList,
} from '@/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, Input, ScreenHeader, SectionHeader } from '@/components/common';
import { LoadingState, ErrorState } from '@/components/common/StateView';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import { walletService } from '@/service/walletService';
import { WALLET_QUERY_KEYS } from '@/hooks/useWallet';
import { useKycStatus } from '@/hooks/useKyc';
import { useIsOnline } from '@/hooks/useIsOnline';
import { haptics } from '@/utils/haptics';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000];

const PAYOUT_METHODS = [
  { id: 'airtel', name: 'Airtel Money', icon: 'phone-portrait-outline' },
  { id: 'tnm', name: 'TNM Mpamba', icon: 'phone-portrait-outline' },
  { id: 'bank', name: 'Bank Transfer', icon: 'card-outline' },
];

export default function WithdrawScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const navigation = useNavigation<
    CompositeNavigationProp<
      NativeStackNavigationProp<WalletStackParamList, 'Withdraw'>,
      BottomTabNavigationProp<AppTabParamList>
    >
  >();
  const queryClient = useQueryClient();
  const isOnline = useIsOnline();

  const [amount, setAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('airtel');
  const [mobileNumber, setMobileNumber] = useState('');
  const [bankDetails, setBankDetails] = useState({ bankName: '', accountName: '', accountNumber: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const { data: balance } = useWalletBalanceLite();
  const balanceValue = balance?.balance ?? 0;
  const currency = balance?.currency ?? 'NGN';

  const { data: kyc, isLoading: isKycLoading, isError: isKycError, refetch: refetchKyc } = useKycStatus();
  const isVerified = kyc?.status === 'approved';

  const numericAmount = parseInt(amount.replace(/[^0-9]/g, ''), 10) || 0;
  const isBank = selectedMethod === 'bank';

  const validateAmount = (): string | '' => {
    if (numericAmount < 1000) return 'Minimum withdrawal is NGN 1,000';
    if (numericAmount > balanceValue) return `Amount exceeds your balance (${currency} ${balanceValue.toLocaleString()})`;
    return '';
  };

  const validateMethod = (): string | '' => {
    if (!isBank && mobileNumber.replace(/\D/g, '').length < 9) {
      return 'Enter the mobile money number to receive your payout';
    }
    if (isBank && (!bankDetails.bankName.trim() || !bankDetails.accountName.trim() || !bankDetails.accountNumber.trim())) {
      return 'Fill in the bank account details';
    }
    return '';
  };

  const handleSubmit = async () => {
    setErrorMessage('');
    if (!isOnline) {
      setErrorMessage("You're offline. Please reconnect and try again.");
      return;
    }
    const amountError = validateAmount();
    if (amountError) { setErrorMessage(amountError); return; }
    const methodError = validateMethod();
    if (methodError) { setErrorMessage(methodError); return; }

    setIsLoading(true);
    setErrorMessage('');
    try {
      await walletService.requestWithdrawal({
        amount: numericAmount,
        method: selectedMethod,
        bankDetails: isBank
          ? {
              bankName: bankDetails.bankName.trim(),
              accountName: bankDetails.accountName.trim(),
              accountNumber: bankDetails.accountNumber.trim(),
            }
          : { mobileNumber: mobileNumber.trim() },
        notes: `Withdrawal via ${selectedMethod}`,
      });
      haptics.success();
      // The balance does NOT change yet — the request is pending. Refresh the
      // payment-request tracker, not the balance (which only moves on approval).
      queryClient.invalidateQueries({ queryKey: ['payment-requests'] });
      navigation.replace('PaymentRequests');
    } catch (e: any) {
      haptics.error();
      setErrorMessage(e?.message ?? 'Withdrawal request failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── KYC gate ────────────────────────────────────────────────────────────────
  if (isKycLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Withdraw Funds" onBack={() => navigation.goBack()} />
        <LoadingState />
      </SafeAreaView>
    );
  }

  if (!isVerified) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Withdraw Funds" onBack={() => navigation.goBack()} />
        {isKycError ? <ErrorState onRetry={() => refetchKyc()} /> : (
          <View style={styles.gateWrap}>
            <Card gap={SPACING.md}>
              <View style={{ alignItems: 'center', gap: SPACING.md }}>
                <Ionicons name="shield-checkmark-outline" size={48} color={COLORS.primary} />
                <Text style={styles.gateTitle}>Identity verification required</Text>
                <Text style={styles.gateText}>
                  {kyc
                    ? 'Your verification is still in review. You can request withdrawals once it is approved — we will recheck automatically.'
                    : 'To protect your money, verify your identity first. It takes a few minutes.'}
                </Text>
                {kyc?.status === 'rejected' && kyc.rejectionReason ? (
                  <Text style={styles.gateRejection}>{kyc.rejectionReason}</Text>
                ) : null}
              </View>
            </Card>
            <Button
              label="Start Verification"
              onPress={() =>
                navigation.navigate('ProfileTab', { screen: 'KYC' })
              }
              fullWidth
              size="lg"
            />
            <Button
              label="Check Again"
              onPress={() => refetchKyc()}
              variant="outline"
              fullWidth
              size="md"
            />
          </View>
        )}
      </SafeAreaView>
    );
  }

  // ── The form ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScreenHeader title="Withdraw Funds" onBack={() => navigation.goBack()} />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.amountSection}>
            <Text style={styles.label}>Amount to withdraw (NGN)</Text>
            <Input
              label=""
              placeholder="e.g. 5000"
              keyboardType="number-pad"
              value={amount}
              onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ''))}
              leftIcon="cash-outline"
            />
            <Text style={styles.balanceNote}>
              Available for withdrawal: {currency} {balanceValue.toLocaleString()}
            </Text>
            <View style={styles.quickAmounts}>
              {QUICK_AMOUNTS.map((a) => (
                <Chip
                  key={a}
                  label={new Intl.NumberFormat('en-NG').format(a)}
                  active={numericAmount === a}
                  onPress={() => setAmount(String(a))}
                />
              ))}
            </View>
          </View>

          <View style={styles.methodSection}>
            <Text style={styles.label}>Receive via</Text>
            {PAYOUT_METHODS.map((method) => (
              <TouchableOpacity
                key={method.id}
                style={[styles.methodRow, selectedMethod === method.id && styles.methodRowActive]}
                onPress={() => setSelectedMethod(method.id)}
              >
                <View style={styles.methodIcon}>
                  <Ionicons name={method.icon as any} size={22} color={selectedMethod === method.id ? COLORS.primary : COLORS.textSecondary} />
                </View>
                <Text style={[styles.methodName, selectedMethod === method.id && { color: COLORS.primary }]}>
                  {method.name}
                </Text>
                {selectedMethod === method.id && (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>

          {isBank ? (
            <View style={{ gap: SPACING.md }}>
              <SectionHeader title="Bank account" variant="overline" />
              <Input
                label="Bank name" placeholder="e.g. FDH Bank"
                value={bankDetails.bankName}
                onChangeText={(v) => setBankDetails((s) => ({ ...s, bankName: v }))}
              />
              <Input
                label="Account name" placeholder="Name on the account"
                value={bankDetails.accountName}
                onChangeText={(v) => setBankDetails((s) => ({ ...s, accountName: v }))}
              />
              <Input
                label="Account number" placeholder="e.g. 1234567890"
                keyboardType="number-pad"
                value={bankDetails.accountNumber}
                onChangeText={(v) => setBankDetails((s) => ({ ...s, accountNumber: v.replace(/[^0-9]/g, '') }))}
              />
            </View>
          ) : (
            <Input
              label={`Mobile money number`}
              placeholder={selectedMethod === 'tnm' ? 'e.g. 08 8123 4567' : 'e.g. 09 9123 4567'}
              keyboardType="phone-pad"
              value={mobileNumber}
              onChangeText={setMobileNumber}
              hint="The number where you want to receive the money"
            />
          )}

          <Card gap={SPACING.xs}>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' }}>
              <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
              <Text style={styles.pendingNote}>
                Request is reviewed before payment. Your balance only changes for approved amounts (see Top-up & Withdrawal Requests on the Wallet screen).
              </Text>
            </View>
          </Card>

          {errorMessage !== '' && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <Button
            label={numericAmount > 0 ? `Request NGN ${new Intl.NumberFormat('en-NG').format(numericAmount)}` : 'Request Withdrawal'}
            onPress={handleSubmit}
            isLoading={isLoading}
            disabled={numericAmount < 1000 || numericAmount > balanceValue}
            fullWidth size="lg"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// Balance read for validation display; shares the Wallet screen's cache key.
function useWalletBalanceLite() {
  return useQuery({
    queryKey: WALLET_QUERY_KEYS.balance,
    queryFn: () => walletService.getBalance(),
    staleTime: 30 * 1000,
  });
}

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  content: { padding: SPACING.screenPadding, gap: SPACING.lg, paddingBottom: SPACING.xxl },
  amountSection: { gap: SPACING.md },
  label: { fontSize: TYPOGRAPHY.fontSize.md, fontFamily: TYPOGRAPHY.fontFamily.medium, color: COLORS.textPrimary },
  balanceNote: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary },
  quickAmounts: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.sm },
  methodSection: { gap: SPACING.sm },
  methodRow: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
    padding: SPACING.md, borderRadius: SPACING.borderRadius.lg,
    borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface,
  },
  methodRowActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  methodIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  methodName: { flex: 1, fontSize: TYPOGRAPHY.fontSize.md, color: COLORS.textPrimary },
  pendingNote: { flex: 1, fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, lineHeight: 20 },
  gateWrap: {
    flex: 1,
    padding: SPACING.screenPadding,
    gap: SPACING.lg,
    justifyContent: 'center',
  },
  gateTitle: {
    fontSize: TYPOGRAPHY.fontSize.lg,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  gateText: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  gateRejection: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.danger,
    textAlign: 'center',
  },
  errorBox: {
    backgroundColor: COLORS.errorBg, borderWidth: 1, borderColor: COLORS.errorBorder,
    borderRadius: SPACING.borderRadius.md, padding: SPACING.md,
  },
  errorText: { color: COLORS.danger, fontSize: TYPOGRAPHY.fontSize.sm, textAlign: 'center' },
});
