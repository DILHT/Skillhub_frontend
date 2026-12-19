// src/components/common/PromptModal.tsx
// A themed, text-input replacement for Alert.alert('...').used wherever the
// backend expects a reason/note with an action: client cancel (reason,
// required), provider decline (reason, optional), provider cancel (reason,
// required), provider complete (notes, optional) and provider accept on
// negotiable-priced services (quoted price, numeric).
//
// RN's Alert.prompt exists only on iOS, and our backend validates
// max-lengths (500–1000 chars), so the modal enforces maxLength and a
// required check before confirming.

import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, ScrollView, KeyboardAvoidingView,
  Platform, StyleSheet, Pressable, TextInput, KeyboardTypeOptions,
} from 'react-native';
import { Button } from './Button';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';

export interface PromptModalProps {
  visible: boolean;
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  /** When true, Confirm stays disabled until the trimmed input is non-empty. */
  required?: boolean;
  /** Mirrors the backend DTO's @MaxLength — the input can't exceed it. */
  maxLength?: number;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export const PromptModal: React.FC<PromptModalProps> = ({
  visible,
  title,
  message,
  placeholder,
  defaultValue = '',
  multiline = false,
  keyboardType = 'default',
  required = false,
  maxLength,
  confirmLabel,
  destructive = false,
  onCancel,
  onConfirm,
}) => {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);

  // Fresh value on each open so a reopened modal doesn't carry the last edit
  useEffect(() => {
    if (visible) setValue(defaultValue);
  }, [visible, defaultValue]);

  const trimmed = value.trim();
  const canConfirm = required ? trimmed.length > 0 : true;

  const confirm = () => {
    if (!canConfirm) return;
    onConfirm(trimmed);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.kav}
      >
        {/* Scrim — tapping it cancels */}
        <Pressable style={styles.scrim} onPress={onCancel} />

        <View style={styles.sheet} pointerEvents="box-none">
          <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>{title}</Text>
            {message ? <Text style={styles.message}>{message}</Text> : null}

            <View
              style={[
                styles.inputWrap,
                { borderColor: focused ? COLORS.primary : COLORS.border },
              ]}
            >
              <TextInput
                style={multiline ? styles.textarea : styles.input}
                placeholder={placeholder}
                placeholderTextColor={COLORS.textTertiary}
                value={value}
                onChangeText={setValue}
                autoFocus
                multiline={multiline}
                keyboardType={keyboardType}
                maxLength={maxLength}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={confirm}
                returnKeyType="done"
              />
            </View>

            {maxLength ? (
              <Text style={styles.counter}>
                {value.length}/{maxLength}
              </Text>
            ) : null}

            <View style={styles.actions}>
              <Button
                label="Cancel"
                variant="outline"
                size="md"
                onPress={onCancel}
                style={styles.btn}
              />
              <Button
                label={confirmLabel}
                variant={destructive ? 'danger' : 'primary'}
                size="md"
                onPress={confirm}
                disabled={!canConfirm}
                style={styles.btn}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    kav: { flex: 1, justifyContent: 'center' },
    scrim: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
    },
    sheet: {
      justifyContent: 'center',
      paddingHorizontal: SPACING.screenPadding,
    },
    sheetContent: {
      backgroundColor: COLORS.surface,
      borderRadius: SPACING.borderRadius.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
      borderWidth: 1,
      borderColor: COLORS.divider,
    },
    title: {
      fontSize: TYPOGRAPHY.fontSize.lg,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    message: {
      fontSize: TYPOGRAPHY.fontSize.sm,
      color: COLORS.textSecondary,
      lineHeight: 20,
    },
    inputWrap: {
      borderWidth: 1,
      borderRadius: SPACING.borderRadius.md,
      backgroundColor: isDark ? COLORS.surface : COLORS.white,
      paddingHorizontal: SPACING.md,
    },
    input: {
      minHeight: 52,
      fontSize: TYPOGRAPHY.fontSize.md,
      color: COLORS.textPrimary,
    },
    textarea: {
      minHeight: 96,
      fontSize: TYPOGRAPHY.fontSize.md,
      color: COLORS.textPrimary,
      textAlignVertical: 'top',
      paddingVertical: SPACING.md,
    },
    counter: {
      alignSelf: 'flex-end',
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.textTertiary,
    },
    actions: {
      flexDirection: 'row',
      gap: SPACING.md,
      marginTop: SPACING.xs,
    },
    btn: { flex: 1 },
  });
