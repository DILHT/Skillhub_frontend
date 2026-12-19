// src/service/profileService.ts
// The /users/me family — profile, social links, privacy, blocks/reports,
// referrals and presence. Contract from the live OpenAPI spec (2026-12-18):
//   GET  /users/me                      → UserProfileDto
//   PUT  /users/me/profile              { UpdateProfileRequest } → UserProfileDto
//   PUT  /users/me/last-seen            (no body — presence ping)
//   GET/PUT /users/me/social-links      (upsert by platform), DELETE /:platform
//   GET/PUT /users/me/privacy           → PrivacySettingsDto
//   GET  /users/blocks                  → BlockedUserDto[]
//   POST/DELETE /users/block/:userId
//   POST /users/report/:userId          { reason, description?, evidenceUrls? }
//   GET  /users/me/referrals[/stats]    POST /users/me/referrals/apply { code }
//
// GET /users/me is also the correct source of truth for the signed-in profile
// (PUT /auth/profile is an alias for PUT /users/me/profile; authService keeps
// its /auth/profile path for backward-compat and both hit the same handler).

import { apiClient } from './api';
import {
  SocialLinkDto,
  SocialLinkPlatform,
  UpsertSocialLinkRequest,
  PrivacySettingsDto,
  UpdatePrivacySettingsRequest,
  BlockedUserDto,
  SubmitReportRequest,
  ReferralStatsDto,
  ReferralRewardDto,
} from '../types/account.types';

// Mirrors UpdateProfileRequest (all fields optional). This is the superset of
// what PUT /auth/profile accepted there — use THIS one for new screens.
export interface UpdateUserProfileRequest {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
  dateOfBirth?: string;
  gender?: string;
  preferredLanguage?: string;
  preferredCurrency?: string;
}

export const profileService = {
  // GET /users/me
  getMe: async () => {
    const response = await apiClient.get('/users/me');
    return response.data;
  },

  // PUT /users/me/profile
  updateMe: async (data: UpdateUserProfileRequest) => {
    const response = await apiClient.put('/users/me/profile', data);
    return response.data;
  },

  // PUT /users/me/last-seen — presence ping; call it when the app foregrounds
  // and every few minutes while active. No meaningful body, returns 2xx.
  pingLastSeen: async (): Promise<void> => {
    await apiClient.put('/users/me/last-seen');
  },

  // GET /users/me/activity/audit-log — own GDPR-visible audit trail
  getActivityLog: async (limit = 20, offset = 0): Promise<{ items: any[]; total: number }> => {
    const response = await apiClient.get('/users/me/activity/audit-log', {
      params: { limit, offset },
    });
    const data = response.data as any;
    const items = data?.items ?? data?.logs ?? data ?? [];
    return {
      items: Array.isArray(items) ? items : [],
      total: data?.total ?? (Array.isArray(items) ? items.length : 0),
    };
  },

  // ── Social links ───────────────────────────────────────────────────────────
  getSocialLinks: async (): Promise<SocialLinkDto[]> => {
    const response = await apiClient.get('/users/me/social-links');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.links ?? []);
  },

  // PUT /users/me/social-links — upsert by platform (upserts, never duplicates)
  upsertSocialLink: async (
    data: UpsertSocialLinkRequest
  ): Promise<SocialLinkDto> => {
    const response = await apiClient.put('/users/me/social-links', data);
    return response.data as SocialLinkDto;
  },

  removeSocialLink: async (platform: SocialLinkPlatform): Promise<void> => {
    await apiClient.delete(`/users/me/social-links/${platform}`);
  },

  // ── Privacy ────────────────────────────────────────────────────────────────
  getPrivacy: async (): Promise<PrivacySettingsDto> => {
    const response = await apiClient.get('/users/me/privacy');
    return response.data as PrivacySettingsDto;
  },

  updatePrivacy: async (
    data: UpdatePrivacySettingsRequest
  ): Promise<PrivacySettingsDto> => {
    const response = await apiClient.put('/users/me/privacy', data);
    return response.data as PrivacySettingsDto;
  },

  // ── Blocks & reports ───────────────────────────────────────────────────────
  getBlockedUsers: async (): Promise<BlockedUserDto[]> => {
    const response = await apiClient.get('/users/blocks');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.blocks ?? []);
  },

  blockUser: async (userId: string): Promise<void> => {
    await apiClient.post(`/users/block/${userId}`);
  },

  unblockUser: async (userId: string): Promise<void> => {
    await apiClient.delete(`/users/block/${userId}`);
  },

  // POST /users/report/:userId
  reportUser: async (userId: string, data: SubmitReportRequest) => {
    const response = await apiClient.post(`/users/report/${userId}`, data);
    return response.data;
  },

  // ── Referrals ──────────────────────────────────────────────────────────────
  getReferralStats: async (): Promise<ReferralStatsDto> => {
    const response = await apiClient.get('/users/me/referrals/stats');
    return response.data as ReferralStatsDto;
  },

  getReferrals: async (): Promise<ReferralRewardDto[]> => {
    const response = await apiClient.get('/users/me/referrals');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.referrals ?? []);
  },

  // POST /users/me/referrals/apply — one-time, post-signup; 4xx with the
  // real reason when the code is wrong/used/self.
  applyReferral: async (code: string): Promise<void> => {
    await apiClient.post('/users/me/referrals/apply', { code });
  },
};
