// src/types/provider.types.ts
// Provider profile extras: skills, certifications, portfolio, availability.
// Field names come straight from the live OpenAPI schemas
// (ProviderSkillDto, CertificationDto, PortfolioItemDto,
// AvailabilityScheduleDto, AvailabilityExceptionDto).

export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

// ── Skills (POST/GET /providers/me/skills, PUT/DELETE :skillId) ──────────────
export interface ProviderSkillDto {
  id: string;
  providerId: string;
  skillId: string;
  proficiencyLevel?: ProficiencyLevel;
  experienceYears?: number | null;
  isPrimary: boolean;
  certificateUrl?: string | null;
  certificateVerified: boolean;
  createdAt: string;
}

export interface AddProviderSkillRequest {
  skillId: string;
  proficiencyLevel?: ProficiencyLevel;
  experienceYears?: number;
  isPrimary?: boolean;
  certificateUrl?: string;
}

export interface UpdateProviderSkillRequest {
  proficiencyLevel?: ProficiencyLevel;
  experienceYears?: number;
  isPrimary?: boolean;
  certificateUrl?: string;
}

// ── Certifications (/providers/me/certifications) ────────────────────────────
export interface CertificationDto {
  id: string;
  providerId: string;
  title: string;
  issuingOrganization: string;
  credentialId?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  documentUrl?: string | null;
  isVerified: boolean;
  verifiedAt?: string | null;
  isExpired: boolean;
  createdAt: string;
}

export interface CreateCertificationRequest {
  title: string;
  issuingOrganization: string;
  credentialId?: string;
  issueDate?: string;
  expiryDate?: string;
  documentUrl?: string;
}

export interface UpdateCertificationRequest extends Partial<CreateCertificationRequest> {
  title?: string;
  issuingOrganization?: string;
}

// ── Portfolio (one per provider — POST returns 409 if it already exists) ─────
export interface PortfolioItemDto {
  id: string;
  providerId: string;
  title: string;
  description?: string | null;
  images: string[];
  skillIds: string[];
  completedAt?: string | null;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePortfolioItemRequest {
  title: string;
  description?: string;
  images?: string[];
  skillIds?: string[];
  completedAt?: string;
  isFeatured?: boolean;
  sortOrder?: number;
}

export interface UpdatePortfolioItemRequest extends Partial<CreatePortfolioItemRequest> {
  title?: string;
}

// ── Availability (GET /providers/me/availability) ────────────────────────────
export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface AvailabilityScheduleDto {
  id: string;
  providerId: string;
  dayOfWeek: DayOfWeek;
  // 'HH:mm' 24h strings
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilityExceptionDto {
  id: string;
  providerId: string;
  // YYYY-MM-DD
  exceptionDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isUnavailable: boolean;
  reason?: string | null;
  createdAt: string;
}

export interface AvailabilityOverviewDto {
  schedules: AvailabilityScheduleDto[];
  exceptions: AvailabilityExceptionDto[];
}

export interface SetScheduleRequest {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  isAvailable?: boolean;
}

export interface SetExceptionRequest {
  exceptionDate: string;
  startTime?: string;
  endTime?: string;
  isUnavailable: boolean;
  reason?: string;
}
