// src/types/account.types.ts
// Account / profile-management DTOs used by the users/profile module.
// Field names come straight from the live OpenAPI schemas
// (SocialLinkDto, PrivacySettingsDto, ReferralStatsDto, LocationDto, …).

// ── Social links (GET/PUT/DELETE /users/me/social-links) ─────────────────────
export type SocialLinkPlatform =
  | 'linkedin'
  | 'instagram'
  | 'twitter'
  | 'facebook'
  | 'portfolio'
  | 'github'
  | 'youtube'
  | 'tiktok';

export interface SocialLinkDto {
  id: string;
  userId: string;
  platform: SocialLinkPlatform;
  url: string;
  createdAt: string;
}

export interface UpsertSocialLinkRequest {
  platform: SocialLinkPlatform;
  url: string;
}

// ── Privacy (GET/PUT /users/me/privacy) ──────────────────────────────────────
export type ProfileVisibility = 'public' | 'registered_only' | 'private';
export type PhoneVisibility = 'hidden' | 'verified_users' | 'public';
export type LocationPrecision = 'exact' | 'city' | 'hidden';
export type ActivityStatusVisibility = 'online' | 'last_seen' | 'offline';

export interface PrivacySettingsDto {
  id: string;
  userId: string;
  profileVisibility: ProfileVisibility;
  phoneVisibility: PhoneVisibility;
  locationPrecision: LocationPrecision;
  activityStatusVisibility: ActivityStatusVisibility;
  showReviews: boolean;
  emailNotifications: string;
  smsNotifications: string;
  marketingEmails: boolean;
  updatedAt: string;
}

export interface UpdatePrivacySettingsRequest {
  profileVisibility?: ProfileVisibility;
  phoneVisibility?: PhoneVisibility;
  locationPrecision?: LocationPrecision;
  activityStatusVisibility?: ActivityStatusVisibility;
  showReviews?: boolean;
  emailNotifications?: 'transactional' | 'digest' | 'all';
  smsNotifications?: 'critical' | 'all';
  marketingEmails?: boolean;
}

// ── Blocks & reports (POST/DELETE /users/block/:id, /users/report/:id) ───────
export interface BlockedUserDto {
  userId: string;
  blockedAt: string;
}

export type ReportReason =
  | 'harassment'
  | 'fraud'
  | 'inappropriate_content'
  | 'spam'
  | 'safety_concern';

export interface SubmitReportRequest {
  reason: ReportReason;
  description?: string;
  evidenceUrls?: string[];
}

// ── Referrals (GET /users/me/referrals[...], POST .../apply) ─────────────────
export interface ReferralStatsDto {
  userId: string;
  referralCode?: string | null;
  totalReferrals: number;
  successfulReferrals: number;
  pendingReferrals: number;
  totalEarnings: number;
}

export interface ReferralRewardDto {
  id: string;
  referrerId: string;
  refereeId: string;
  status: string;
  referrerCredit: number;
  refereeCredit: number;
  qualifyingAction?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

// ── Locations (client + provider share LocationDto) ──────────────────────────
// Same DTO is returned by /clients/me/locations and /providers/me/locations.
export interface LocationDto {
  id: string;
  userId: string;
  latitude: number;
  longitude: number;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  postalCode?: string | null;
  countryCode?: string | null;
  formattedAddress?: string | null;
  placeId?: string | null;
  label?: string | null;
  isPrimary: boolean;
  isLiveLocation?: boolean;
  accuracyMeters?: number | null;
  serviceRadiusKm?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AddLocationRequest {
  latitude: number;
  longitude: number;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  stateProvince?: string;
  postalCode?: string;
  countryCode?: string;
  formattedAddress?: string;
  placeId?: string;
  label?: string;
  isPrimary?: boolean;
  serviceRadiusKm?: number;
}

export interface UpdateLocationRequest extends Omit<AddLocationRequest, 'latitude' | 'longitude'> {
  latitude?: number;
  longitude?: number;
}

export interface UpdateLiveLocationRequest {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}
