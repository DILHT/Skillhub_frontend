// src/hooks/useAccount.ts
// Account-management wiring over profileService (the /users/me family) and
// locationService (saved + live client locations). Follows the useBooking /
// useProviderProfile patterns: useQuery for reads, useMutation + invalidate
// for writes.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { profileService, UpdateUserProfileRequest } from '../service/profileService';
import {
  UpsertSocialLinkRequest,
  SocialLinkPlatform,
  UpdatePrivacySettingsRequest,
  LocationDto,
  AddLocationRequest,
  UpdateLocationRequest,
} from '../types/account.types';
import { locationService } from '../service/locationService';

export const ACCOUNT_QUERY_KEYS = {
  me: ['users', 'me'] as const,
  socialLinks: ['users', 'me', 'social-links'] as const,
  privacy: ['users', 'me', 'privacy'] as const,
  referralsStats: ['users', 'me', 'referrals', 'stats'] as const,
  referrals: ['users', 'me', 'referrals'] as const,
  blocks: ['users', 'blocks'] as const,
};

export const LOCATION_QUERY_KEYS = {
  clientLocations: ['client-locations'] as const,
  clientPrimary: ['client-locations', 'primary'] as const,
};

// GET /users/me — canonical profile for the signed-in user (role, avatar,
// preferredCurrency, profileCompleteness…).
export function useMyProfile() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.me,
    queryFn: () => profileService.getMe(),
    staleTime: 2 * 60 * 1000,
  });
}

// PUT /users/me — profile edit (name, bio, avatarUrl, preferences). Also
// invalidates auth-profile consumers so both profile sources stay in sync.
export function useUpdateMyProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateUserProfileRequest) => profileService.updateMe(data),
    onSuccess: (updated) => {
      qc.setQueryData(ACCOUNT_QUERY_KEYS.me, updated);
      qc.invalidateQueries({ queryKey: ['auth-profile'] });
    },
  });
}

// PUT /users/me/last-seen — call this when the app foregrounds. Fire-and-
// forget: nothing to cache.
export function usePingLastSeen() {
  return useMutation({
    mutationFn: () => profileService.pingLastSeen(),
  });
}

// ── Social links ─────────────────────────────────────────────────────────────
export function useSocialLinks() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.socialLinks,
    queryFn: () => profileService.getSocialLinks(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpsertSocialLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpsertSocialLinkRequest) => profileService.upsertSocialLink(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEYS.socialLinks }),
  });
}

export function useRemoveSocialLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (platform: SocialLinkPlatform) => profileService.removeSocialLink(platform),
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEYS.socialLinks }),
  });
}

// ── Privacy ──────────────────────────────────────────────────────────────────
export function usePrivacySettings() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.privacy,
    queryFn: () => profileService.getPrivacy(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdatePrivacy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePrivacySettingsRequest) => profileService.updatePrivacy(data),
    onSuccess: (updated) => qc.setQueryData(ACCOUNT_QUERY_KEYS.privacy, updated),
  });
}

// ── Blocks & reports ─────────────────────────────────────────────────────────
export function useBlockedUsers() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.blocks,
    queryFn: () => profileService.getBlockedUsers(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.blockUser(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEYS.blocks }),
  });
}

export function useUnblockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => profileService.unblockUser(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEYS.blocks }),
  });
}

// POST /users/report/:userId — one-shot, invalidates nothing
export function useReportUser() {
  return useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: Parameters<typeof profileService.reportUser>[1] }) =>
      profileService.reportUser(userId, data),
  });
}

// ── Referrals ────────────────────────────────────────────────────────────────
export function useReferralStats() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.referralsStats,
    queryFn: () => profileService.getReferralStats(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useMyReferrals() {
  return useQuery({
    queryKey: ACCOUNT_QUERY_KEYS.referrals,
    queryFn: () => profileService.getReferrals(),
    staleTime: 5 * 60 * 1000,
  });
}

// POST /users/me/referrals/apply — post-signup one-shot
export function useApplyReferral() {
  return useMutation({
    mutationFn: (code: string) => profileService.applyReferral(code),
  });
}

// ── Client saved locations ───────────────────────────────────────────────────
// GET /clients/me/locations — the "home / office" list on the address step
export function useClientLocations(enabled = true) {
  return useQuery({
    queryKey: LOCATION_QUERY_KEYS.clientLocations,
    queryFn: () => locationService.getClientLocations(),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePrimaryClientLocation(enabled = true) {
  return useQuery({
    queryKey: LOCATION_QUERY_KEYS.clientPrimary,
    queryFn: () => locationService.getPrimaryClientLocation(),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}

// POST /clients/me/locations — also refreshes the primary list, because a
// row with isPrimary=true silently replaces the old primary.
export function useAddClientLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: AddLocationRequest) => locationService.addClientLocation(data),
    onSuccess: (created: LocationDto) => {
      qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientLocations });
      if (created?.isPrimary) {
        qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientPrimary });
      }
    },
  });
}

export function useUpdateClientLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ locationId, data }: { locationId: string; data: UpdateLocationRequest }) =>
      locationService.updateClientLocation(locationId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientLocations });
      qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientPrimary });
    },
  });
}

export function useDeleteClientLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => locationService.deleteClientLocation(locationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientLocations });
      qc.invalidateQueries({ queryKey: LOCATION_QUERY_KEYS.clientPrimary });
    },
  });
}

// PUT /clients/me/locations/live — GPS ping. Not cached; the mutation result
// is thrown away and the caller owns the throttling.
export function useUpdateClientLiveLocation() {
  return useMutation({
    mutationFn: (data: { latitude: number; longitude: number; accuracyMeters?: number }) =>
      locationService.updateClientLiveLocation(data),
  });
}
