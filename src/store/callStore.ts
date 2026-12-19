// src/store/callStore.ts
// Active-call state for the full-screen call overlay. Kept out of React
// navigation so a call can appear over ANY screen (a ringing incoming call
// must interrupt whatever the user is doing).

import { create } from 'zustand';
import type { CallSession, AgoraToken } from '../service/callService';

export type CallParty = 'caller' | 'callee';

export interface ActiveCallState {
  session: CallSession | null;
  party: CallParty;
  /** callee display info resolved at initiation/watch time */
  peer: { id: string; name: string; avatar: string | null };
  /** backend-supplied agora credentials (caller gets them from initiate) */
  agora: AgoraToken | null;
  /** UI state machine for the overlay */
  phase: 'connecting' | 'ringing' | 'active' | 'ended';
  outcomePrompt: boolean;
  /** set for one ended-call tick so the post-call sheet can show */
  endedOutcome?: 'answered' | 'missed' | 'rejected' | 'failed';

  startCall: (input: {
    session: CallSession;
    agora: AgoraToken;
    peer: { id: string; name: string; avatar: string | null };
  }) => void;
  receiveIncoming: (input: {
    session: CallSession;
    peer: { id: string; name: string; avatar: string | null };
  }) => void;
  setPhase: (phase: ActiveCallState['phase']) => void;
  setPeer: (peer: ActiveCallState['peer']) => void;
  clearCall: () => void;
  showOutcome: () => void;
  dismissOutcome: () => void;
}

export const useCallStore = create<ActiveCallState>((set) => ({
  session: null,
  party: 'caller',
  peer: { id: '', name: '', avatar: null },
  agora: null,
  phase: 'connecting',
  outcomePrompt: false,
  endedOutcome: undefined,

  startCall: ({ session, agora, peer }) =>
    set({ session, agora, peer, party: 'caller', phase: 'ringing', outcomePrompt: false, endedOutcome: undefined }),
  receiveIncoming: ({ session, peer }) =>
    set({ session, agora: null, peer, party: 'callee', phase: 'ringing', outcomePrompt: false, endedOutcome: undefined }),
  setPhase: (phase) => set({ phase }),
  setPeer: (peer) => set({ peer }),
  clearCall: () =>
    set({
      session: null, agora: null, phase: 'connecting', outcomePrompt: false, endedOutcome: undefined,
      peer: { id: '', name: '', avatar: null },
    }),
  showOutcome: () => set({ outcomePrompt: true }),
  dismissOutcome: () => set({ outcomePrompt: false, endedOutcome: undefined }),
}));
