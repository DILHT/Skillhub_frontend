// src/screens/calls/ActiveCallScreen.tsx
// Full-screen call overlay — rendered on top of the entire app whenever the
// call store has an active session. Handles both roles:
//   caller → "Calling {peer}…" → connected → ended (+ job-outcome prompt)
//   callee → incoming ringing → Accept/Decline
// Audio joins through Agora (native dev build); in Expo Go the REST call
// lifecycle still runs and the screen shows a friendly "dev build needed"
// note so the flow is testable end-to-end without audio.

import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated,
  Easing, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallStore } from '@/store/callStore';
import { callService } from '@/service/callService';
import { setupEngineForCall, teardownEngine, setMicMuted } from '@/service/agoraEngine';
import { Avatar } from '@/components/common/Avatar';
import { Button } from '@/components/common';
import { useAppTheme } from '@/context/ThemeContext';
import { AppColors } from '@/constants/theme';
import { SPACING } from '@/constants/spacing';
import { TYPOGRAPHY } from '@/constants/typography';

const NO_ANSWER_TIMEOUT_MS = 45_000;

const OUTCOME_STORE_KEY = 'nearby:call-outcomes';

export default function ActiveCallScreen() {
  const { colors: COLORS, isDark } = useAppTheme();
  const styles = makeStyles(COLORS, isDark);

  const session = useCallStore((s) => s.session);
  const party = useCallStore((s) => s.party);
  const peer = useCallStore((s) => s.peer);
  const agora = useCallStore((s) => s.agora);
  const phase = useCallStore((s) => s.phase);
  const outcomePrompt = useCallStore((s) => s.outcomePrompt);
  const setPhase = useCallStore((s) => s.setPhase);
  const showOutcome = useCallStore((s) => s.showOutcome);
  const dismissOutcome = useCallStore((s) => s.dismissOutcome);
  const clearCall = useCallStore((s) => s.clearCall);

  const [isMuted, setIsMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const audioUnavailable = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulse = useRef(new Animated.Value(0.85)).current;

  // ── AUDIO JOIN ──────────────────────────────────────────────────────────────
  const joinAudio = async () => {
    if (!agora || !session) return;
    const engine = await setupEngineForCall(
      {
        appId: agora.appId,
        token: agora.token,
        channel: agora.channelName,
        uid: agora.uid,
      },
      {
        onJoinChannelSuccess: () => {
          if (party === 'caller') setPhase('connecting');
        },
        onUserJoined: () => setPhase('active'),
        onUserOffline: () => {
          // The other side dropped — close out the same way as hangup
          handleLocalEnd();
        },
        onError: () => {
          // Transport errors leave the UI in 'connecting' — user can hang up.
        },
      }
    );
    if (!engine && !audioUnavailable.current) audioUnavailable.current = true;
  };

  // ── Caller lifecycle: start join + ring timeout on mount ───────────────────
  useEffect(() => {
    if (!session || party !== 'caller' || phase === 'active' || phase === 'ended') return;
    joinAudio();
    if (!timeoutRef.current) {
      timeoutRef.current = setTimeout(() => {
        // read the CURRENT phase from the store — the closure's phase is stale
        if (useCallStore.getState().phase !== 'active') handleLocalEnd('no_answer');
      }, NO_ANSWER_TIMEOUT_MS);
    }
    return () => {
      if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, party]);

  // ── Callee: answer/reject ───────────────────────────────────────────────────
  const acceptIncoming = async () => {
    if (!session) return;
    setPhase('connecting');
    try {
      const token = await callService.answer(session.id);
      useCallStore.setState({ agora: token });
      await joinAudio();
      // Callee starts audio immediately; peer-join event flips to active.
    } catch (e: any) {
      Alert.alert("Couldn't connect", e?.message ?? 'Please try again.');
      await handleLocalEnd();
    }
  };

  const declineIncoming = async () => {
    if (session) {
      try { await callService.reject(session.id); } catch {}
    }
    clearCall();
  };

  // ── Hangup / finish ─────────────────────────────────────────────────────────
  const handleLocalEnd = async (reason?: string) => {
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    const hadConnection = phase === 'active';
    setPhase('ended');
    await teardownEngine();
    if (session) {
      try { await callService.end(session.id, reason ?? (party === 'caller' ? 'caller_hung_up' : 'callee_hung_up')); } catch {}
    }
    if (hadConnection && party === 'caller') {
      showOutcome();
    } else {
      dismissOutcome();
      clearCall();
    }
  };

  const recordOutcome = async (outcome: string) => {
    try {
      const raw = await AsyncStorage.getItem(OUTCOME_STORE_KEY);
      const log = raw ? JSON.parse(raw) : [];
      log.push({ callId: session?.id, peerId: peer.id, outcome, at: new Date().toISOString() });
      await AsyncStorage.setItem(OUTCOME_STORE_KEY, JSON.stringify(log.slice(-50)));
    } catch {}
    dismissOutcome();
    clearCall();
  };

  // ── Call timer while active ─────────────────────────────────────────────────
  useEffect(() => {
    if (phase === 'active') {
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    }
    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
  }, [phase]);

  // Ringing pulse animation
  useEffect(() => {
    if (phase === 'ringing') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.05, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0.85, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulse.setValue(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (!session) return null;

  const mmss = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const statusLine =
    phase === 'ringing'
      ? party === 'caller' ? 'Calling…' : 'Incoming call'
      : phase === 'connecting'
        ? 'Connecting…'
        : phase === 'active'
          ? mmss
          : 'Call ended';

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={styles.safe}>
        {/* AVATAR + IDENTITY */}
        <View style={styles.identity}>
          <Animated.View
            style={{
              width: 120, height: 120, alignItems: 'center', justifyContent: 'center',
              transform: [{ scale: pulse }],
            }}
          >
            <Avatar
              uri={peer.avatar}
              name={peer.name || peer.id}
              size="xl"
            />
          </Animated.View>
          <Text style={styles.peerName}>{peer.name || 'NEARBY user'}</Text>
          <Text style={styles.statusLine}>{statusLine}</Text>
          {audioUnavailable.current && (
            <Text style={styles.audioNote}>
              In-app audio needs the NEARBY app build — the call session still records.
            </Text>
          )}
          {party === 'callee' && phase === 'ringing' ? (
            <ActivityIndicator color={COLORS.white} style={{ marginTop: SPACING.md }} />
          ) : null}
        </View>

        {/* CONTROLS */}
        {party === 'callee' && phase === 'ringing' ? (
          <View style={styles.controls}>
            <TouchableOpacity style={[styles.controlBtn, styles.declineBtn]} onPress={declineIncoming}>
              <Ionicons name="close" size={28} color={COLORS.white} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.controlBtn, styles.answerBtn]} onPress={acceptIncoming}>
              <Ionicons name="call" size={28} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {phase !== 'ended' && (
              <View style={styles.controlsWide}>
                <TouchableOpacity
                  style={[styles.controlBtn, styles.secondaryBtn]}
                  onPress={() => { const next = !isMuted; setIsMuted(next); setMicMuted(next); }}
                >
                  <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={24} color={COLORS.white} />
                  <Text style={styles.controlBtnLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.controlBtn, styles.declineBtn]} onPress={() => handleLocalEnd()}>
                  <Ionicons name="call" size={26} color={COLORS.white} style={{ transform: [{ rotate: '135deg' }] }} />
                  <Text style={styles.controlBtnLabel}>End</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {/* POST-CALL JOB OUTCOME (caller only, connected calls) */}
        {outcomePrompt && (
          <View style={styles.outcomeSheet}>
            <Text style={styles.outcomeTitle}>How did the call go?</Text>
            <Text style={styles.outcomeHint}>
              {peer.name ? `Did you and ${peer.name.split(' ')[0]} agree on a job?` : 'Did you agree on a job?'}
            </Text>
            <Button label="Yes — job agreed" onPress={() => recordOutcome('job_agreed')} fullWidth size="md" />
            <Button label="Nothing agreed yet" variant="outline" onPress={() => recordOutcome('nothing_yet')} fullWidth size="md" />
            <TouchableOpacity onPress={() => { dismissOutcome(); clearCall(); }}>
              <Text style={styles.outcomeDismiss}>Close</Text>
            </TouchableOpacity>
            <Text style={styles.outcomeFoot}>
              Job outcomes keep NEARBY recommendations trustworthy. Disputed confirmations are reviewed.
            </Text>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const makeStyles = (COLORS: AppColors, isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: COLORS.navy,
      zIndex: 9999,
      elevation: 50,
    },
    safe: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACING.xxl },
    identity: { alignItems: 'center', gap: SPACING.md, flex: 1, justifyContent: 'center' },
    peerName: {
      fontSize: TYPOGRAPHY.fontSize.xxl,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.white,
    },
    statusLine: { fontSize: TYPOGRAPHY.fontSize.md, color: COLORS.onNavyMuted },
    audioNote: {
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.onNavyMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
      lineHeight: 18,
    },
    controls: { flexDirection: 'row', gap: SPACING.xl, paddingBottom: SPACING.xl },
    controlsWide: {
      flexDirection: 'row',
      gap: SPACING.xl,
      alignItems: 'flex-end',
      paddingBottom: SPACING.xl,
    },
    controlBtn: {
      width: 76, height: 76, borderRadius: 38,
      alignItems: 'center', justifyContent: 'center',
    },
    secondaryBtn: {
      backgroundColor: 'rgba(255,255,255,0.14)',
      width: 76, height: 76, borderRadius: 38,
    },
    answerBtn: { backgroundColor: COLORS.success },
    declineBtn: { backgroundColor: COLORS.danger },
    controlBtnLabel: { fontSize: 10, color: COLORS.white, marginTop: 2 },
    outcomeSheet: {
      position: 'absolute',
      left: 0, right: 0, bottom: 0,
      backgroundColor: COLORS.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: SPACING.lg,
      gap: SPACING.sm,
      alignItems: 'center',
    },
    outcomeTitle: {
      fontSize: TYPOGRAPHY.fontSize.lg,
      fontWeight: TYPOGRAPHY.fontWeight.semibold,
      color: COLORS.textPrimary,
    },
    outcomeHint: { fontSize: TYPOGRAPHY.fontSize.sm, color: COLORS.textSecondary, marginBottom: SPACING.sm },
    outcomeDismiss: { color: COLORS.textTertiary, padding: SPACING.xs, marginTop: 2 },
    outcomeFoot: {
      fontSize: TYPOGRAPHY.fontSize.xs,
      color: COLORS.textTertiary,
      textAlign: 'center',
      marginTop: SPACING.xs,
    },
  });
