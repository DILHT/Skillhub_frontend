// src/screens/profile/DeleteAccountScreen.tsx
// Real account deletion against:
//   POST /auth/account/delete/request { password } → { message, deletionToken }
//      (backend verifies the password, flags deletion, emails an OTP code)
//   POST /auth/account/delete { deletionToken, confirmationCode }
// After confirmation the local session is wiped (same path as logout).

import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ProfileStackParamList } from '@/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Input, ScreenHeader } from '@/components/common';
import { useAuthStore } from '@/store/authStore';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/service/authService';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import { useIsOnline } from '@/hooks/useIsOnline';

export default function DeleteAccountScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList, 'DeleteAccount'>>();
  const user = useAuthStore((s) => s.user);
  const { logout } = useAuth();
  const isOnline = useIsOnline();

  // 1 = password + request, 2 = emailed OTP code + confirm
  const [step, setStep] = useState<1 | 2>(1);
  const [password, setPassword] = useState('');
  const [deletionToken, setDeletionToken] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleRequest = async () => {
    setErrorMessage('');
    if (!isOnline) {
      setErrorMessage("You're offline. Please reconnect and try again.");
      return;
    }
    if (!password) {
      setErrorMessage('Enter your password to confirm this is you.');
      return;
    }
    setIsLoading(true);
    try {
      const { message, deletionToken: token } =
        await authService.requestAccountDeletion(password);
      if (!token) {
        setErrorMessage('Could not start the deletion request. Please try again.');
        return;
      }
      setDeletionToken(token);
      setStep(2);
      Alert.alert(
        'Check your email',
        message ||
          'We sent a confirmation code to your registered email address.'
      );
    } catch (e: any) {
      setErrorMessage(e?.message ?? 'Could not submit the request. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMessage('');
    if (!isOnline) {
      setErrorMessage("You're offline. Please reconnect and try again.");
      return;
    }
    if (!otpCode.trim()) {
      setErrorMessage('Enter the confirmation code from your email.');
      return;
    }
    setIsLoading(true);
    try {
      await authService.confirmAccountDeletion(deletionToken, otpCode.trim());
      // Deletion confirmed server-side — clear the local session immediately
      await logout();
      // logout() typically resets the navigation root; this return avoids
      // working with screens that no longer exist.
      return;
    } catch (e: any) {
      setErrorMessage(
        e?.message ?? 'Wrong code or the request expired. Start again from your password.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScreenHeader title="Delete Account" onBack={() => navigation.goBack()} />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.warningBox}>
            <Ionicons name="warning-outline" size={22} color={COLORS.danger} />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>This can't be undone later</Text>
              <Text style={styles.warningText}>
                Deleting removes your profile, bookings history and wallet access for this
                account. If you deleted it by mistake, contact support to reactivate
              </Text>
            </View>
          </View>

          <Card gap={SPACING.sm}>
            <Text style={styles.accountLabel}>Account</Text>
            <Text style={styles.accountValue}>{user?.email ?? '—'}</Text>
          </Card>

          {step === 1 ? (
            <>
              <Text style={styles.stepText}>
                Step 1 of 2 — confirm your password. We'll then send a confirmation code to your email.
              </Text>
              <Input
                label="Your password"
                placeholder="Enter your password"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                leftIcon="lock-closed-outline"
              />
              {errorMessage !== '' && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}
              <Button
                label="Continue"
                onPress={handleRequest}
                isLoading={isLoading}
                fullWidth
                size="lg"
              />
              <Button
                label="Cancel — keep my account"
                variant="outline"
                onPress={() => navigation.goBack()}
                fullWidth
                size="md"
              />
            </>
          ) : (
            <>
              <Text style={styles.stepText}>
                Step 2 of 2 — enter the confirmation code we emailed to you.
              </Text>
              <Input
                label="Confirmation code"
                placeholder="e.g. 123456"
                keyboardType="number-pad"
                value={otpCode}
                onChangeText={(v) => setOtpCode(v.replace(/[^0-9]/g, ''))}
                leftIcon="mail-outline"
              />
              {errorMessage !== '' && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}
              <Button
                label="Delete My Account"
                onPress={handleConfirm}
                isLoading={isLoading}
                variant="danger"
                fullWidth
                size="lg"
              />
              <Button
                label="Back to step 1"
                variant="outline"
                onPress={() => {
                  setStep(1);
                  setOtpCode('');
                  setErrorMessage('');
                }}
                fullWidth
                size="md"
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  content: { padding: SPACING.screenPadding, gap: SPACING.md, paddingBottom: SPACING.xxl },
  warningBox: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: SPACING.borderRadius.md,
    alignItems: 'flex-start',
  },
  warningTitle: {
    fontSize: TYPOGRAPHY.fontSize.md,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.danger,
    marginBottom: 2,
  },
  warningText: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  accountLabel: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textTertiary },
  accountValue: { fontSize: TYPOGRAPHY.fontSize.md, color: COLORS.textPrimary },
  stepText: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: SPACING.borderRadius.md,
    padding: SPACING.md,
  },
  errorText: { color: COLORS.danger, fontSize: TYPOGRAPHY.fontSize.sm, textAlign: 'center' },
});
