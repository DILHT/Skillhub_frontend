// src/service/callService.ts
// Wire-up for the backend calls module. Contract verified against
// src/application/calls/dto/call.dto.ts:
//   POST /calls          { calleeId, type: 'voice'|'video'|'consultation', bookingId? }
//     → { session: CallSessionDto, agoraToken: AgoraTokenDto { appId, token, channelName, uid, expiresAt } }
//   POST /calls/:id/answer → AgoraTokenDto (callee joins)
//   POST /calls/:id/reject → session
//   POST /calls/:id/end    { reason? } → session
//   GET  /calls/:id/token  → AgoraTokenDto (reconnect/refresh)
//   GET  /calls/me?status=&type=&limit=&offset= → { sessions: CallSessionDto[], total }

import { apiClient } from './api';

export type CallType = 'voice' | 'video' | 'consultation';

// Statuses the backend sets (domain/calls/enums/call.enum.ts)
export type CallStatus =
  | 'initiated' | 'ringing' | 'answered' | 'in_progress'
  | 'ended_caller' | 'ended_callee' | 'missed' | 'rejected'
  | 'failed' | 'cancelled';

export interface AgoraToken {
  appId: string;
  token: string | null;
  channelName: string;
  uid: number;
  expiresAt: number; // unix seconds
}

export interface CallSession {
  id: string;
  callerId: string;
  calleeId: string;
  bookingId?: string | null;
  type: CallType;
  status: CallStatus;
  endReason?: string | null;
  agoraChannelName: string;
  durationSeconds?: number | null;
  initiatedAt: string;
  answeredAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
}

export interface IncomingCall {
  session: CallSession;
  // Resolved by the watcher from the users/:id/public endpoint
  peerName?: string | null;
  peerAvatar?: string | null;
}

export const callService = {
  initiate: async (calleeId: string, type: CallType = 'voice', bookingId?: string): Promise<{
    session: CallSession;
    agoraToken: AgoraToken;
  }> => {
    const response = await apiClient.post('/calls/initiate', {
      calleeId,
      type,
      ...(bookingId ? { bookingId } : {}),
    });
    const data = response.data as any;
    return { session: data.session, agoraToken: data.agoraToken };
  },

  // POST /calls/:id/answer — verified live-spec (2026-12-18): returns
  // InitiateCallResponseDto { session, agoraToken }, NOT a bare AgoraTokenDto
  // like the earlier local backend did. Screens already destructure
  // `session.agoraToken` elsewhere, so here we return the extracted token to
  // keep answer() drop-in compatible with ActiveCallScreen, and stash nothing
  // else: use answerFull() when the updated session (status/answeredAt) is
  // needed too.
  answer: async (sessionId: string): Promise<AgoraToken> => {
    const { agoraToken } = await callService.answerFull(sessionId);
    return agoraToken;
  },

  // Same endpoint, full response — includes the updated CallSessionDto.
  answerFull: async (sessionId: string): Promise<{
    session: CallSession;
    agoraToken: AgoraToken;
  }> => {
    const response = await apiClient.post(`/calls/${sessionId}/answer`);
    const data = response.data as any;
    // Backward-compat: older local builds returned the bare token object.
    if (data?.agoraToken) return { session: data.session, agoraToken: data.agoraToken };
    return { session: data, agoraToken: data as AgoraToken };
  },

  reject: async (sessionId: string): Promise<void> => {
    await apiClient.post(`/calls/${sessionId}/reject`);
  },

  // POST /calls/:id/end { reason? } — reason is one of the EndCallRequest
  // enum values (completed_normally / caller_hung_up / callee_hung_up /
  // network_failure / timeout / rejected / service_error / no_answer).
  end: async (sessionId: string, reason?: string): Promise<void> => {
    await apiClient.post(`/calls/${sessionId}/end`, reason ? { reason } : {});
  },

  refreshToken: async (sessionId: string): Promise<AgoraToken> => {
    const response = await apiClient.get(`/calls/${sessionId}/token`);
    return response.data as AgoraToken;
  },

  // GET /calls/:id — re-fetch a session (both participants allowed)
  getSession: async (sessionId: string): Promise<CallSession> => {
    const response = await apiClient.get(`/calls/${sessionId}`);
    return response.data as CallSession;
  },

  // GET /calls/me — history, optional filters: status, type, bookingId.
  getMyCalls: async (params?: {
    status?: CallStatus;
    type?: CallType;
    bookingId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ sessions: CallSession[]; total: number }> => {
    const response = await apiClient.get('/calls/me', {
      params: {
        limit: params?.limit ?? 20,
        ...(params?.offset !== undefined ? { offset: params.offset } : {}),
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.type ? { type: params.type } : {}),
        ...(params?.bookingId ? { bookingId: params.bookingId } : {}),
      },
    });
    const data = response.data as any;
    const rawList = data?.sessions ?? [];
    return {
      sessions: Array.isArray(rawList) ? rawList : [],
      total: data?.total ?? (Array.isArray(rawList) ? rawList.length : 0),
    };
  },

  // Poll for a call that is currently trying to reach me. The watcher runs
  // this every few seconds while the app is foregrounded.
  pollIncoming: async (): Promise<CallSession | null> => {
    const { sessions } = await callService.getMyCalls({ status: 'ringing', limit: 1 });
    return sessions[0] ?? null;
  },
};
