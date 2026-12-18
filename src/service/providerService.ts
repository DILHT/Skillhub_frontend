// src/service/providerService.ts
// All field names verified against backend .d.ts DTOs before writing.
// Provider-extras block (skills / certifications / portfolio / availability)
// added 2026-12-18 against the live OpenAPI spec.

import { apiClient } from './api';
import {
  ProviderSkillDto,
  AddProviderSkillRequest,
  UpdateProviderSkillRequest,
  CertificationDto,
  CreateCertificationRequest,
  UpdateCertificationRequest,
  PortfolioItemDto,
  CreatePortfolioItemRequest,
  UpdatePortfolioItemRequest,
  AvailabilityOverviewDto,
  AvailabilityScheduleDto,
  AvailabilityExceptionDto,
  SetScheduleRequest,
  SetExceptionRequest,
} from '../types/provider.types';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ProviderBookingStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'disputed';

export type ServicePricingType = 'fixed' | 'hourly' | 'negotiable' | 'starting_from';

export interface ProviderServiceDto {
  id: string;
  providerId: string;
  skillId: string;
  skillName?: string;
  categoryId?: string;
  categoryName?: string;
  title: string;
  description?: string | null;
  pricingType: ServicePricingType;
  basePrice?: number | null;
  currency: string;
  priceUnit?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  estimatedDurationMinutes?: number | null;
  isRemoteAvailable: boolean;
  requiresMaterials: boolean;
  images: string[];
  tags: string[];
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ProviderBookingDto {
  id: string;
  clientId: string;
  providerId: string;
  serviceId: string;
  skillId: string;
  title: string;
  description?: string | null;
  status: ProviderBookingStatus;
  pricingType: ServicePricingType;
  quotedPrice?: number | null;
  currency: string;
  // Original ISO datetime from backend
  scheduledAt: string;
  // Derived by transformProviderBooking — safe to display directly
  scheduledDate: string;
  scheduledTime: string;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  address?: string | null;
  isRemote: boolean;
  clientNotes?: string | null;
  providerNotes?: string | null;
  paymentStatus: string;
  escrowAmount?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderProfileData {
  id: string;
  userId: string;
  headline: string | null;
  professionalSummary: string | null;
  yearsOfExperience: number | null;
  isCertified: boolean;
  badgeVerified: boolean;
  averageRating: number;
  totalReviews: number;
  totalJobsCompleted: number;
  responseRate: number;
  responseTimeMinutes: number | null;
  maxTravelDistanceKm: number | null;
  isAvailableNow: boolean;
  acceptsRemote: boolean;
  subscriptionStatus: string;
  createdAt: string;
  updatedAt: string;
}

// Special shape returned by GET /providers/me/profile
export interface ProviderProfileResponse {
  hasProfile: boolean;
  message?: string;
  profile?: ProviderProfileData;
}

export interface SkillCategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  iconUrl?: string | null;
  parentId?: string | null;
  isActive: boolean;
}

export interface SkillItem {
  id: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  slug: string;
  isActive: boolean;
  requiresCertification: boolean;
}

// What the create-service form sends — covers the required + common optional fields
export interface CreateServicePayload {
  skillId: string;          // required — UUID from skill picker
  title: string;
  description?: string;
  pricingType: ServicePricingType;  // 'fixed' | 'hourly' | 'negotiable' | 'starting_from'
  basePrice?: number;
  currency?: string;
  priceUnit?: string;
  minPrice?: number;
  maxPrice?: number;
  estimatedDurationMinutes?: number;
  isRemoteAvailable?: boolean;
  requiresMaterials?: boolean;
  tags?: string[];
}

export interface UpdateServicePayload {
  skillId?: string;
  title?: string;
  description?: string | null;
  pricingType?: ServicePricingType;
  basePrice?: number | null;
  currency?: string;
  isRemoteAvailable?: boolean;
  requiresMaterials?: boolean;
  estimatedDurationMinutes?: number | null;
  isActive?: boolean;
  tags?: string[];
}

export interface CreateProfilePayload {
  headline?: string;
  professionalSummary?: string;
  yearsOfExperience?: number;
  acceptsRemote?: boolean;
  maxTravelDistanceKm?: number;
}

export interface UpdateProfilePayload {
  headline?: string;
  professionalSummary?: string;
  yearsOfExperience?: number;
  acceptsRemote?: boolean;
  maxTravelDistanceKm?: number;
  responseTimeMinutes?: number;
}

// ── Public provider discovery types ──────────────────────────────────────────

// Shape of GET /providers/search rows (ProviderProfileDto — verified against
// the backend DTO). Name/photo are NOT on this payload; the card enriches
// itself via GET /users/:id/public.
export interface ProviderDiscoveryProfile {
  id: string;
  userId: string;
  headline?: string | null;
  professionalSummary?: string | null;
  yearsOfExperience?: number | null;
  isCertified: boolean;
  badgeVerified: boolean;
  averageRating: number;
  totalReviews: number;
  totalJobsCompleted: number;
  responseRate: number;
  responseTimeMinutes?: number | null;
  maxTravelDistanceKm?: number | null;
  isAvailableNow: boolean;
  acceptsRemote: boolean;
  subscriptionStatus: string;
  subscriptionExpiresAt?: string | null;
}

export interface PublicUserCard {
  id: string;
  fullName?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  isOnline?: boolean;
}

export interface ProviderSearchFilters {
  query?: string;
  isAvailableNow?: boolean;
  badgeVerified?: boolean;
  minRating?: number;
  limit?: number;
  offset?: number;
}

// ── State machine ─────────────────────────────────────────────────────────────

// Valid provider actions per booking status — UI enforces this
export const PROVIDER_ACTIONS: Record<ProviderBookingStatus, readonly string[]> = {
  pending:     ['accept', 'decline', 'provider-cancel'],
  accepted:    ['start', 'provider-cancel'],
  in_progress: ['complete'],
  declined:    [],
  completed:   [],
  cancelled:   [],
  disputed:    [],
};

// Safe accessor — the backend can send a status this map has no case for
// (NO_SHOW, EXPIRED, …). Unknown statuses simply offer no actions.
export function getProviderActions(
  status: ProviderBookingStatus | string
): readonly string[] {
  return PROVIDER_ACTIONS[status as ProviderBookingStatus] ?? [];
}

export function canProviderAct(status: ProviderBookingStatus | string): boolean {
  return getProviderActions(status).length > 0;
}

// ── Transform ─────────────────────────────────────────────────────────────────

// Reuses the same scheduledAt→date/time split used by bookingService
function transformProviderBooking(raw: any): ProviderBookingDto {
  const scheduledAt: string = raw.scheduledAt ?? '';
  const tIndex = scheduledAt.indexOf('T');
  const scheduledDate = tIndex > -1 ? scheduledAt.slice(0, tIndex) : scheduledAt;
  const scheduledTime = tIndex > -1 ? scheduledAt.slice(tIndex + 1, tIndex + 6) : '';

  return {
    ...raw,
    scheduledDate,
    scheduledTime,
    status: ((raw.status as string) ?? 'pending').toLowerCase() as ProviderBookingStatus,
    paymentStatus: ((raw.paymentStatus as string) ?? 'unpaid').toLowerCase(),
    isRemote: raw.isRemote ?? false,
  };
}

// ── Service ───────────────────────────────────────────────────────────────────

export const providerService = {

  // GET /services/my/services — returns a plain array (not paginated)
  getMyServices: async (): Promise<ProviderServiceDto[]> => {
    const response = await apiClient.get('/services/my/services');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.services ?? []);
  },

  // POST /services — provider is auto-attached from JWT
  createService: async (payload: CreateServicePayload): Promise<ProviderServiceDto> => {
    const response = await apiClient.post('/services', payload);
    return response.data;
  },

  // PUT /services/:id — all fields optional; ownership enforced server-side
  updateService: async (id: string, payload: UpdateServicePayload): Promise<ProviderServiceDto> => {
    const response = await apiClient.put(`/services/${id}`, payload);
    return response.data;
  },

  // PATCH /services/:id/toggle-active — no body; flips isActive
  toggleServiceActive: async (id: string): Promise<ProviderServiceDto> => {
    const response = await apiClient.patch(`/services/${id}/toggle-active`);
    return response.data;
  },

  // GET /bookings/provider/incoming — paginated, optional ?status= filter
  getIncomingBookings: async (params?: {
    status?: ProviderBookingStatus;
    limit?: number;
    offset?: number;
  }): Promise<{ bookings: ProviderBookingDto[]; total: number }> => {
    const query: Record<string, any> = { limit: params?.limit ?? 50 };
    if (params?.status) query.status = params.status;
    if (params?.offset !== undefined) query.offset = params.offset;

    if (__DEV__) console.info('[API][bookings] request', { url: '/bookings/provider/incoming', query });
    try {
      const response = await apiClient.get('/bookings/provider/incoming', { params: query });
      if (__DEV__) console.info('[API][bookings] response', { status: response.status, isArray: Array.isArray(response.data) });
      const data = response.data as any;
      const rawList = data?.bookings ?? data ?? [];

      return {
        bookings: Array.isArray(rawList) ? rawList.map(transformProviderBooking) : [],
        total: data?.total ?? rawList.length,
      };
    } catch (e: any) {
      // TEMP DEBUG: surface the real error instead of the generic cloud screen
      if (__DEV__) console.error('[API][bookings] FAILED', {
        message: e?.message,
        status: e?.status,
        code: e?.code,
        isNetworkError: e?.isNetworkError,
      });
      throw e;
    }
  },

  // GET /bookings/:id — full detail for one booking. The backend only
  // authorises actual participants; a provider gets the provider-view DTO
  // (adminNotes stripped), a client gets the client-view (providerNotes
  // stripped too). The provider detail screen uses this so bookings outside
  // the list's first pages still open.
  getBookingById: async (id: string): Promise<ProviderBookingDto> => {
    const response = await apiClient.get(`/bookings/${id}`);
    return transformProviderBooking(response.data);
  },

  // PATCH /bookings/:id/accept  body: AcceptBookingRequest
  acceptBooking: async (
    id: string,
    data?: { quotedPrice?: number; providerNotes?: string }
  ): Promise<ProviderBookingDto> => {
    const response = await apiClient.patch(`/bookings/${id}/accept`, data ?? {});
    return transformProviderBooking(response.data);
  },

  // PATCH /bookings/:id/decline  body: DeclineBookingRequest
  declineBooking: async (
    id: string,
    data?: { reason?: string }
  ): Promise<ProviderBookingDto> => {
    const response = await apiClient.patch(`/bookings/${id}/decline`, data ?? {});
    return transformProviderBooking(response.data);
  },

  // PATCH /bookings/:id/start  (no body; accepted → in_progress)
  startBooking: async (id: string): Promise<ProviderBookingDto> => {
    const response = await apiClient.patch(`/bookings/${id}/start`);
    return transformProviderBooking(response.data);
  },

  // PATCH /bookings/:id/complete  body: CompleteBookingRequest
  completeBooking: async (
    id: string,
    data?: { providerNotes?: string }
  ): Promise<ProviderBookingDto> => {
    const response = await apiClient.patch(`/bookings/${id}/complete`, data ?? {});
    return transformProviderBooking(response.data);
  },

  // PATCH /bookings/:id/provider-cancel — provider cancels while
  // pending or accepted. Backend requires a non-empty reason (max 500).
  providerCancelBooking: async (
    id: string,
    data: { reason: string }
  ): Promise<ProviderBookingDto> => {
    const response = await apiClient.patch(
      `/bookings/${id}/provider-cancel`,
      data,
    );
    return transformProviderBooking(response.data);
  },

  // ── Public provider discovery (Nearby) ──────────────────────────────────────

  // GET /providers/search — public, paginated. Server-side fields only
  // (isAvailableNow/badgeVerified/minRating/query + paging); geo params are a
  // backend ask (see docs/BACKEND-FIXES.md).
  searchProviders: async (
    filters: ProviderSearchFilters = {}
  ): Promise<{ profiles: ProviderDiscoveryProfile[]; total: number }> => {
    const response = await apiClient.get('/providers/search', {
      params: {
        limit: filters.limit ?? 20,
        ...(filters.offset !== undefined ? { offset: filters.offset } : {}),
        ...(filters.query ? { query: filters.query } : {}),
        ...(filters.isAvailableNow !== undefined ? { isAvailableNow: filters.isAvailableNow } : {}),
        ...(filters.badgeVerified !== undefined ? { badgeVerified: filters.badgeVerified } : {}),
        ...(filters.minRating !== undefined ? { minRating: filters.minRating } : {}),
      },
    });
    const data = response.data as any;
    const rawList = data?.profiles ?? data ?? [];
    return {
      profiles: Array.isArray(rawList) ? rawList : [],
      total: data?.total ?? (Array.isArray(rawList) ? rawList.length : 0),
    };
  },

  // GET /users/:id/public — public profile fragment for provider cards
  getUserPublic: async (userId: string): Promise<PublicUserCard> => {
    const response = await apiClient.get(`/users/${userId}/public`);
    const data = response.data as any;
    return {
      id: data?.id ?? userId,
      fullName: data?.fullName ?? null,
      displayName: data?.displayName ?? null,
      avatarUrl: data?.avatarUrl ?? null,
      isOnline: Boolean(data?.isOnline),
    };
  },

  // POST /providers/profile — create the provider profile for the first time
  createProfile: async (payload: CreateProfilePayload): Promise<ProviderProfileData> => {
    const response = await apiClient.post('/providers/profile', payload);
    return response.data;
  },

  // PUT /providers/me/profile — update an existing provider profile
  updateProfile: async (payload: UpdateProfilePayload): Promise<ProviderProfileData> => {
    const response = await apiClient.put('/providers/me/profile', payload);
    return response.data;
  },

  // GET /providers/me/profile — returns { hasProfile, message?, profile? }
  // Falls back gracefully if the backend returns a bare ProviderProfileDto
  getMyProviderProfile: async (): Promise<ProviderProfileResponse> => {
    const response = await apiClient.get('/providers/me/profile');
    const data = response.data as any;

    if (typeof data?.hasProfile === 'boolean') {
      return data as ProviderProfileResponse;
    }
    // Bare profile shape (if backend changes)
    if (data?.id) {
      return { hasProfile: true, profile: data as ProviderProfileData };
    }
    return { hasProfile: false };
  },

  // PUT /providers/me/availability-now  body: { isAvailableNow: boolean }
  setAvailabilityNow: async (isAvailableNow: boolean): Promise<ProviderProfileData> => {
    const response = await apiClient.put('/providers/me/availability-now', { isAvailableNow });
    return response.data;
  },

  // GET /skill-categories  → SkillCategoryDto[] (flat, has parentId)
  getSkillCategories: async (): Promise<SkillCategoryItem[]> => {
    const response = await apiClient.get('/skill-categories');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.categories ?? []);
  },

  // GET /skill-categories/:id/skills  → SkillDto[]
  getSkillsByCategory: async (categoryId: string): Promise<SkillItem[]> => {
    const response = await apiClient.get(`/skill-categories/${categoryId}/skills`);
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.skills ?? []);
  },

  // ── Provider extras (skills, certifications, portfolio, availability) ──────

  // GET /providers/me/skills → ProviderSkillDto[]
  getMySkills: async (): Promise<ProviderSkillDto[]> => {
    const response = await apiClient.get('/providers/me/skills');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.skills ?? []);
  },

  // POST /providers/me/skills { AddProviderSkillRequest } → ProviderSkillDto
  addSkill: async (payload: AddProviderSkillRequest): Promise<ProviderSkillDto> => {
    const response = await apiClient.post('/providers/me/skills', payload);
    return response.data as ProviderSkillDto;
  },

  // PUT /providers/me/skills/:skillId { UpdateProviderSkillRequest }
  updateSkill: async (
    skillId: string,
    payload: UpdateProviderSkillRequest
  ): Promise<ProviderSkillDto> => {
    const response = await apiClient.put(`/providers/me/skills/${skillId}`, payload);
    return response.data as ProviderSkillDto;
  },

  // DELETE /providers/me/skills/:skillId
  removeSkill: async (skillId: string): Promise<void> => {
    await apiClient.delete(`/providers/me/skills/${skillId}`);
  },

  // ── Certifications ─────────────────────────────────────────────────────────
  // GET /providers/me/certifications → CertificationDto[]
  getMyCertifications: async (): Promise<CertificationDto[]> => {
    const response = await apiClient.get('/providers/me/certifications');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.certifications ?? []);
  },

  // POST /providers/me/certifications { CreateCertificationRequest }
  addCertification: async (
    payload: CreateCertificationRequest
  ): Promise<CertificationDto> => {
    const response = await apiClient.post('/providers/me/certifications', payload);
    return response.data as CertificationDto;
  },

  // PUT /providers/me/certifications/:certId
  updateCertification: async (
    certId: string,
    payload: UpdateCertificationRequest
  ): Promise<CertificationDto> => {
    const response = await apiClient.put(`/providers/me/certifications/${certId}`, payload);
    return response.data as CertificationDto;
  },

  // DELETE /providers/me/certifications/:certId
  removeCertification: async (certId: string): Promise<void> => {
    await apiClient.delete(`/providers/me/certifications/${certId}`);
  },

  // ── Portfolio (ONE per provider — POST 409s if it already exists) ──────────
  // GET /providers/me/portfolio → PortfolioItemDto | null (not created yet)
  getMyPortfolio: async (): Promise<PortfolioItemDto | null> => {
    try {
      const response = await apiClient.get('/providers/me/portfolio');
      const data = response.data as any;
      if (!data?.id) return null;
      return data as PortfolioItemDto;
    } catch (e: any) {
      if (e?.status === 404) return null;
      throw e;
    }
  },

  // POST /providers/me/portfolio — 409 when a portfolio already exists
  createPortfolio: async (
    payload: CreatePortfolioItemRequest
  ): Promise<PortfolioItemDto> => {
    const response = await apiClient.post('/providers/me/portfolio', payload);
    return response.data as PortfolioItemDto;
  },

  // PUT /providers/me/portfolio
  updatePortfolio: async (
    payload: UpdatePortfolioItemRequest
  ): Promise<PortfolioItemDto> => {
    const response = await apiClient.put('/providers/me/portfolio', payload);
    return response.data as PortfolioItemDto;
  },

  // DELETE /providers/me/portfolio
  deletePortfolio: async (): Promise<void> => {
    await apiClient.delete('/providers/me/portfolio');
  },

  // ── Availability ───────────────────────────────────────────────────────────
  // GET /providers/me/availability → { schedules: [], exceptions: [] }
  getMyAvailability: async (): Promise<AvailabilityOverviewDto> => {
    const response = await apiClient.get('/providers/me/availability');
    const data = response.data as any;
    return {
      schedules: data?.schedules ?? [],
      exceptions: data?.exceptions ?? [],
    };
  },

  // Public: GET /providers/:providerId/availability (drives the slot picker)
  getProviderAvailability: async (
    providerId: string
  ): Promise<AvailabilityOverviewDto> => {
    const response = await apiClient.get(`/providers/${providerId}/availability`);
    const data = response.data as any;
    return {
      schedules: data?.schedules ?? [],
      exceptions: data?.exceptions ?? [],
    };
  },

  // POST /providers/me/availability/schedules — upserts by dayOfWeek
  setSchedule: async (payload: SetScheduleRequest): Promise<AvailabilityScheduleDto> => {
    const response = await apiClient.post('/providers/me/availability/schedules', payload);
    return response.data as AvailabilityScheduleDto;
  },

  // DELETE /providers/me/availability/schedules/:scheduleId
  removeSchedule: async (scheduleId: string): Promise<void> => {
    await apiClient.delete(`/providers/me/availability/schedules/${scheduleId}`);
  },

  // POST /providers/me/availability/exceptions — holiday / special hours
  setException: async (payload: SetExceptionRequest): Promise<AvailabilityExceptionDto> => {
    const response = await apiClient.post('/providers/me/availability/exceptions', payload);
    return response.data as AvailabilityExceptionDto;
  },

  // DELETE /providers/me/availability/exceptions/:exceptionId
  removeException: async (exceptionId: string): Promise<void> => {
    await apiClient.delete(`/providers/me/availability/exceptions/${exceptionId}`);
  },

  // ── Public extras (shown on the provider profile screen) ───────────────────
  // GET /providers/:providerId/skills | /certifications | /portfolio
  getProviderSkills: async (providerId: string): Promise<ProviderSkillDto[]> => {
    const response = await apiClient.get(`/providers/${providerId}/skills`);
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.skills ?? []);
  },

  getProviderCertifications: async (providerId: string): Promise<CertificationDto[]> => {
    const response = await apiClient.get(`/providers/${providerId}/certifications`);
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.certifications ?? []);
  },

  getProviderPortfolio: async (providerId: string): Promise<PortfolioItemDto | null> => {
    try {
      const response = await apiClient.get(`/providers/${providerId}/portfolio`);
      const data = response.data as any;
      if (!data?.id) return null;
      return data as PortfolioItemDto;
    } catch (e: any) {
      if (e?.status === 404) return null;
      throw e;
    }
  },

  // Public profile: GET /providers/:id — ProviderProfileDto (public endpoint)
  getProviderProfile: async (providerId: string): Promise<any> => {
    const response = await apiClient.get(`/providers/${providerId}`);
    return response.data;
  },

  // GET /providers/available-now — public, no params (server returns those
  // with isAvailableNow=true; ordering is subscription-priority, then rating)
  getAvailableNow: async (): Promise<ProviderDiscoveryProfile[]> => {
    const response = await apiClient.get('/providers/available-now');
    const data = response.data as any;
    const list = Array.isArray(data) ? data : (data?.profiles ?? []);
    return list as ProviderDiscoveryProfile[];
  },

  // GET /providers/top-rated — public
  getTopRated: async (): Promise<ProviderDiscoveryProfile[]> => {
    const response = await apiClient.get('/providers/top-rated');
    const data = response.data as any;
    const list = Array.isArray(data) ? data : (data?.profiles ?? []);
    return list as ProviderDiscoveryProfile[];
  },

  // ── Provider-suggested taxonomy (catalog gap fillers) ──────────────────────
  // POST /skills/suggest — backend queues the suggestion for admin approval
  // (isActive=false until approved; the response is the created SkillDto).
  suggestSkill: async (payload: { name: string; categoryId: string }): Promise<SkillItem> => {
    const response = await apiClient.post('/skills/suggest', payload);
    return response.data as SkillItem;
  },

  // POST /skill-categories/suggest — same approval flow
  suggestCategory: async (payload: { name: string; description?: string }): Promise<SkillCategoryItem> => {
    const response = await apiClient.post('/skill-categories/suggest', payload);
    return response.data as SkillCategoryItem;
  },
};
