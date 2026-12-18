// src/hooks/useIncomingCallWatcher.ts
// Polls GET /calls/me?status=ringing every 8s while the app is foregrounded
// and authenticated, and raises the incoming-call overlay. Push notifications
// will replace/augment this once the backend's push payload shape is set —
// polling is the honest v1 (works with the app open).
//
// The poller is a single hook mounted once in RootNavigator — NOT inside
// screens, so an incoming call interrupts whatever the user is doing.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { callService } from '../service/callService';
import { providerService } from '../service/providerService';
import { useCallStore } from '../store/callStore';
import { useAuthStore } from '../store/authStore';

const POLL_INTERVAL_MS = 8000;

export function useIncomingCallWatcher() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeSessionId = useCallStore((s) => s.session?.id);
  const party = useCallStore((s) => s.party);
  const receiveIncoming = useCallStore((s) => s.receiveIncoming);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPollingRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) return;

    const poll = async () => {
      if (isPollingRef.current) return;
      if (useCallStore.getState().session) return; // already in a call
      isPollingRef.current = true;
      try {
        const incoming = await callService.pollIncoming();
        if (incoming) {
          // Resolve the caller's public identity for the overlay
          let peer = { id: incoming.callerId, name: '', avatar: null as string | null };
          try {
            const pub = await providerService.getUserPublic(incoming.callerId);
            peer = { id: incoming.callerId, name: pub.fullName || pub.displayName || '', avatar: pub.avatarUrl ?? null };
          } catch {}
          receiveIncoming({ session: incoming, peer });
        }
      } catch {
        // polling failures are silent — the next tick retries
      } finally {
        isPollingRef.current = false;
      }
    };

    // poll immediately, then every interval while foregrounded
    poll();
    timerRef.current = setInterval(() => {
      if (AppState.currentState === 'active') poll();
    }, POLL_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [isAuthenticated, activeSessionId, party, receiveIncoming]);
}
