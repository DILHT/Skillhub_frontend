// src/screens/auth/KYCScreen.tsx
// Real submission against POST /kyc/submit (multipart/form-data — verified
// against the backend controller): level=BASIC, documentType, idFront+selfie
// required (+ idBack for two-sided documents). GET /kyc/status drives the
// banner: pending shows review state, rejection shows the reason, approval
// replaces the form with a verified card.

import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Alert, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ProfileStackParamList } from '@/navigation/AppNavigator';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, SectionHeader } from '@/components/common';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ErrorState, LoadingState } from '@/components/common/StateView';
import { kycService, KycDocumentType, isIdBackRequired } from '@/service/kycService';
import { KYC_QUERY_KEYS } from '@/hooks/useKyc';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { showImageSourceChooser, PickedImage } from '@/utils/imagePicker';
import { haptics } from '@/utils/haptics';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';
import { safeFormatDate } from '@/utils/dateHelpers';

type SlotKey = 'idFront' | 'idBack' | 'selfie';

interface UploadSlot {
  key: SlotKey;
  label: string;
  description: string;
  uri: PickedImage | null;
}

const DOCUMENT_TYPES: Array<{ value: KycDocumentType; label: string; icon: string }> = [
  { value: 'national_id', label: 'National ID', icon: 'card-outline' },
  { value: 'passport', label: 'Passport', icon: 'book-outline' },
  { value: 'drivers_license', label: "Driver's License", icon: 'car-outline' },
];

const EMPTY_SLOTS: UploadSlot[] = [
  { key: 'idFront', label: 'ID Front', description: 'Clear photo of the front of your ID', uri: null },
  { key: 'idBack', label: 'ID Back', description: 'Clear photo of the back of your ID', uri: null },
  { key: 'selfie', label: 'Selfie with ID', description: 'Hold your ID next to your face', uri: null },
];

function UploadCard({
  slot,
  required,
  onPress,
  COLORS,
  uploadStyles,
}: {
  slot: UploadSlot;
  required: boolean;
  onPress: () => void;
  COLORS: AppColors;
  uploadStyles: ReturnType<typeof makeUploadStyles>;
}) {
  return (
    <TouchableOpacity style={uploadStyles.card} onPress={onPress} activeOpacity={0.8}>
      {slot.uri ? (
        <>
          <Image source={{ uri: slot.uri.uri }} style={uploadStyles.preview} resizeMode="cover" />
          <View style={uploadStyles.uploadedBadge}>
            <Ionicons name="checkmark-circle" size={20} color={COLORS.successText} />
            <Text style={uploadStyles.uploadedText}>Attached</Text>
          </View>
        </>
      ) : (
        <View style={uploadStyles.placeholder}>
          <Ionicons name="cloud-upload-outline" size={32} color={COLORS.textTertiary} />
          <Text style={uploadStyles.placeholderLabel}>{slot.label}</Text>
          <Text style={uploadStyles.placeholderDesc}>{slot.description}</Text>
          {required && (
            <View style={uploadStyles.requiredBadge}>
              <Text style={uploadStyles.requiredText}>Required</Text>
            </View>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function KYCScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const uploadStyles = makeUploadStyles(COLORS, isDark);
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList, 'KYC'>>();
  const queryClient = useQueryClient();

  const [selectedDoc, setSelectedDoc] = useState<KycDocumentType>('national_id');
  const [slots, setSlots] = useState<UploadSlot[]>(EMPTY_SLOTS);

  // Existing status — a submission may already be pending/approved/rejected
  const { data: existing, isLoading, isError, refetch } = useStatusQuery();

  // The back of the ID only applies to two-sided documents
  const idBackRequired = isIdBackRequired(selectedDoc);

  const submitMutation = useMutation({
    mutationFn: () =>
      kycService.submitKyc({
        documentType: selectedDoc,
        idFront: slots.find((s) => s.key === 'idFront')!.uri!,
        selfie: slots.find((s) => s.key === 'selfie')!.uri!,
        idBack: slots.find((s) => s.key === 'idBack')?.uri ?? null,
      }),
    onSuccess: (status) => {
      queryClient.setQueryData(KYC_QUERY_KEYS.status, status);
      haptics.success();
      Alert.alert(
        'Submitted for Review',
        'Your documents were uploaded. Identity checks usually take a little while — you will see the result here and on your profile.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    },
    onError: (error: any) => {
      Alert.alert(
        'Submission Failed',
        error?.message ?? 'Please try again. Check your connection — large photos can take a while.'
      );
    },
  });

  const requiredKeys: SlotKey[] = idBackRequired ? ['idFront', 'idBack', 'selfie'] : ['idFront', 'selfie'];
  const canSubmit = requiredKeys.every(
    (key) => slots.find((s) => s.key === key)?.uri != null
  );

  const handleUpload = (key: SlotKey) => {
    showImageSourceChooser((img) => {
      if (img) {
        setSlots((prev) =>
          prev.map((s) => (s.key === key ? { ...s, uri: img } : s))
        );
      }
    });
  };

  // Existing/approved/rejected states replace the form
  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Identity Verification" onBack={() => navigation.goBack()} />
        <LoadingState />
      </SafeAreaView>
    );
  }

  if (isError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Identity Verification" onBack={() => navigation.goBack()} />
        <ErrorState onRetry={() => refetch()} />
      </SafeAreaView>
    );
  }

  if (existing && existing.status === 'approved') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Identity Verification" onBack={() => navigation.goBack()} />
        <View style={styles.statusWrap}>
          <Ionicons name="shield-checkmark" size={64} color={COLORS.successText} />
          <Text style={styles.statusTitle}>Identity verified</Text>
          <Text style={styles.statusText}>
            Your identity ({(existing.identityDocumentType ?? '').replace(/_/g, ' ')}) was approved
            {existing.approvedAt ? ` on ${safeFormatDate(existing.approvedAt, 'd MMM yyyy')}` : ''}.
            Deposits to your wallet and withdrawals are unlocked.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (existing && (existing.status === 'pending_review' || existing.status === 'in_progress')) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Identity Verification" onBack={() => navigation.goBack()} />
        <View style={styles.statusWrap}>
          <Ionicons name="hourglass-outline" size={64} color={COLORS.primary} />
          <Text style={styles.statusTitle}>Verification in review</Text>
          <Text style={styles.statusText}>
            Your documents were submitted
            {existing.submittedAt ? ` on ${safeFormatDate(existing.submittedAt, 'd MMM yyyy')}` : ''}.
            Come back here to check the result.
          </Text>
        </View>
        <Button
          label="Check Again"
          onPress={() => refetch()}
          variant="outline"
          fullWidth
          size="md"
          style={styles.statusAction}
        />
      </SafeAreaView>
    );
  }

  const rejected = existing?.status === 'rejected';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Identity Verification" onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* INFO BANNER */}
        <View style={styles.infoBanner}>
          <Ionicons name="shield-checkmark-outline" size={24} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>Why we verify your identity</Text>
            <Text style={styles.infoText}>
              Verification helps keep NEARBY safe for everyone. Your documents are only used for identity checks.
            </Text>
          </View>
        </View>

        {rejected && (
          <View style={[styles.infoBanner, { backgroundColor: COLORS.errorBg }]}>
            <Ionicons name="warning-outline" size={24} color={COLORS.danger} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoTitle, { color: COLORS.danger }]}>
                Your last submission was rejected
              </Text>
              <Text style={styles.infoText}>
                {existing?.rejectionReason ?? 'Check your document photos and try again.'}
              </Text>
            </View>
          </View>
        )}

        {/* DOCUMENT TYPE */}
        <SectionHeader title="Select document type" />
        <View style={styles.docTypeRow}>
          {DOCUMENT_TYPES.map((doc) => (
            <Chip
              key={doc.value}
              label={doc.label}
              icon={doc.icon as keyof typeof Ionicons.glyphMap}
              active={selectedDoc === doc.value}
              size="md"
              onPress={() => setSelectedDoc(doc.value)}
            />
          ))}
        </View>

        {/* UPLOAD SLOTS */}
        <SectionHeader title="Upload documents" />
        <View style={styles.uploadGrid}>
          {slots.map((slot) => (
            <UploadCard
              key={slot.key}
              slot={slot}
              required={slot.key === 'selfie' || slot.key === 'idFront' || (slot.key === 'idBack' && idBackRequired)}
              COLORS={COLORS}
              onPress={() => handleUpload(slot.key)}
              uploadStyles={uploadStyles}
            />
          ))}
        </View>

        {/* TIPS */}
        <View style={styles.tipsCard}>
          <Text style={styles.tipsTitle}>Tips for a successful submission</Text>
          {[
            'Make sure the document is not expired',
            'All text must be clearly readable',
            'No glare or shadows on the document',
            'The full document must be visible in the photo',
          ].map((tip) => (
            <View key={tip} style={styles.tipRow}>
              <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.primary} />
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          ))}
        </View>

        <Button
          label="Submit for Verification"
          onPress={() => submitMutation.mutate()}
          isLoading={submitMutation.isPending}
          disabled={!canSubmit}
          fullWidth
          size="lg"
          style={{ marginTop: SPACING.md }}
        />

        {!canSubmit && (
          <Text style={styles.requiredNote}>
            Please attach all required documents to continue
          </Text>
        )}

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// Local query wiring (kept beside the screen; the key lives in useKyc.ts)
function useStatusQuery() {
  return useQuery({
    queryKey: KYC_QUERY_KEYS.status,
    queryFn: () => kycService.getMyStatus(),
    staleTime: 60 * 1000,
  });
}

const makeUploadStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  card: {
    height: 140,
    borderRadius: SPACING.borderRadius.lg,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    overflow: 'hidden',
    backgroundColor: COLORS.inputBackground,
  },
  preview: { width: '100%', height: '100%' },
  uploadedBadge: {
    position: 'absolute', bottom: SPACING.sm, right: SPACING.sm,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.successBg, paddingHorizontal: SPACING.sm,
    paddingVertical: 3, borderRadius: SPACING.borderRadius.full,
  },
  uploadedText: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.successText, fontFamily: TYPOGRAPHY.fontFamily.medium },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.xs, padding: SPACING.md },
  placeholderLabel: { fontSize: TYPOGRAPHY.fontSize.sm, fontFamily: TYPOGRAPHY.fontFamily.medium, color: COLORS.textPrimary },
  placeholderDesc: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.textTertiary, textAlign: 'center' },
  requiredBadge: {
    backgroundColor: COLORS.primaryLight, paddingHorizontal: SPACING.sm,
    paddingVertical: 2, borderRadius: SPACING.borderRadius.full, marginTop: 2,
  },
  requiredText: { fontSize: TYPOGRAPHY.fontSize.xs, color: COLORS.primary },
});

const makeStyles = (COLORS: AppColors, _isDark: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.screenPadding, gap: SPACING.lg },
  statusWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.screenPadding,
    gap: SPACING.md,
  },
  statusTitle: {
    fontSize: TYPOGRAPHY.fontSize.lg,
    fontFamily: TYPOGRAPHY.fontFamily.medium,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  statusText: {
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  statusAction: { marginHorizontal: SPACING.screenPadding },
  infoBanner: {
    flexDirection: 'row', gap: SPACING.md,
    backgroundColor: COLORS.primaryLight,
    borderRadius: SPACING.borderRadius.lg,
    padding: SPACING.md, alignItems: 'flex-start',
  },
  infoTitle: { fontSize: TYPOGRAPHY.fontSize.sm, fontFamily: TYPOGRAPHY.fontFamily.medium, color: COLORS.primary, marginBottom: 4 },
  infoText: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, lineHeight: 20 },
  docTypeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flexWrap: 'wrap' },
  uploadGrid: { gap: SPACING.md },
  tipsCard: {
    backgroundColor: COLORS.surface, borderRadius: SPACING.borderRadius.lg,
    padding: SPACING.md, gap: SPACING.sm,
    borderWidth: 1, borderColor: COLORS.divider,
  },
  tipsTitle: { fontSize: TYPOGRAPHY.fontSize.sm, fontFamily: TYPOGRAPHY.fontFamily.medium, color: COLORS.textPrimary },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  tipText: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, flex: 1, lineHeight: 20 },
  requiredNote: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textTertiary, textAlign: 'center', marginTop: SPACING.sm },
});
