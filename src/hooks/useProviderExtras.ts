// src/hooks/useProviderExtras.ts
// Provider profile extras: skills, certifications, portfolio, availability,
// own locations. Queries + mutations follow the useProviderProfile pattern.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { providerService } from '../service/providerService';
import {
  AddProviderSkillRequest,
  UpdateProviderSkillRequest,
  CreateCertificationRequest,
  UpdateCertificationRequest,
  CreatePortfolioItemRequest,
  UpdatePortfolioItemRequest,
  SetScheduleRequest,
  SetExceptionRequest,
} from '../types/provider.types';
import {
  AddLocationRequest,
  UpdateLocationRequest,
} from '../types/account.types';
import { locationService } from '../service/locationService';

const KEYS = {
  skills: ['provider-skills', 'me'] as const,
  certifications: ['provider-certifications', 'me'] as const,
  portfolio: ['provider-portfolio', 'me'] as const,
  availability: ['provider-availability', 'me'] as const,
  locations: ['provider-locations', 'me'] as const,
};

export function invalidateProviderExtras(qc: ReturnType<typeof useQueryClient>) {
  Object.values(KEYS).forEach((key) => qc.invalidateQueries({ queryKey: key }));
}

// ── Skills ───────────────────────────────────────────────────────────────────
export function useMyProviderSkills() {
  return useQuery({
    queryKey: KEYS.skills,
    queryFn: () => providerService.getMySkills(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAddProviderSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: AddProviderSkillRequest) => providerService.addSkill(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useUpdateProviderSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ skillId, data }: { skillId: string; data: UpdateProviderSkillRequest }) =>
      providerService.updateSkill(skillId, data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useRemoveProviderSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (skillId: string) => providerService.removeSkill(skillId),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

// ── Certifications ───────────────────────────────────────────────────────────
export function useMyCertifications() {
  return useQuery({
    queryKey: KEYS.certifications,
    queryFn: () => providerService.getMyCertifications(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAddCertification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCertificationRequest) => providerService.addCertification(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useUpdateCertification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ certId, data }: { certId: string; data: UpdateCertificationRequest }) =>
      providerService.updateCertification(certId, data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useRemoveCertification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (certId: string) => providerService.removeCertification(certId),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

// ── Portfolio (one per provider — create 409s if it exists, so callers should
// prefer updatePortfolio once a portfolio has been fetched) ───────────────────
export function useMyPortfolio() {
  return useQuery({
    queryKey: KEYS.portfolio,
    queryFn: () => providerService.getMyPortfolio(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreatePortfolio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreatePortfolioItemRequest) => providerService.createPortfolio(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useUpdatePortfolio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePortfolioItemRequest) => providerService.updatePortfolio(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useDeletePortfolio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => providerService.deletePortfolio(),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

// ── Availability ─────────────────────────────────────────────────────────────
// GET /providers/me/availability → { schedules, exceptions }
export function useMyAvailability() {
  return useQuery({
    queryKey: KEYS.availability,
    queryFn: () => providerService.getMyAvailability(),
    staleTime: 5 * 60 * 1000,
  });
}

// POST /providers/me/availability/schedules — upserts by dayOfWeek
export function useSetSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SetScheduleRequest) => providerService.setSchedule(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useRemoveSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) => providerService.removeSchedule(scheduleId),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useSetException() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SetExceptionRequest) => providerService.setException(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useRemoveException() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (exceptionId: string) => providerService.removeException(exceptionId),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

// ── Provider locations ───────────────────────────────────────────────────────
export function useMyProviderLocations() {
  return useQuery({
    queryKey: KEYS.locations,
    queryFn: () => locationService.getProviderLocations(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAddProviderLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: AddLocationRequest) => locationService.addProviderLocation(data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useUpdateProviderLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ locationId, data }: { locationId: string; data: UpdateLocationRequest }) =>
      locationService.updateProviderLocation(locationId, data),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

export function useDeleteProviderLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => locationService.deleteProviderLocation(locationId),
    onSuccess: () => invalidateProviderExtras(qc),
  });
}

// PUT /providers/me/locations/live — GPS ping while "available now"
export function useUpdateProviderLiveLocation() {
  return useMutation({
    mutationFn: (data: { latitude: number; longitude: number; accuracyMeters?: number }) =>
      locationService.updateProviderLiveLocation(data),
  });
}
