// src/service/locationService.ts
// Saved + live locations for clients and providers (the DTO is shared —
// LocationDto). Contract from the live OpenAPI spec (2026-12-18):
//   GET    /clients/me/locations            → LocationDto[]
//   GET    /clients/me/locations/primary    → LocationDto
//   POST   /clients/me/locations            { AddLocationRequest } → LocationDto
//   PUT    /clients/me/locations/:id        { UpdateLocationRequest } → LocationDto
//   DELETE /clients/me/locations/:id
//   PUT    /clients/me/locations/live       { latitude, longitude, accuracyMeters? }
// Identical set under /providers/me/locations (+ /providers/me/locations/live).

import { apiClient } from './api';
import {
  LocationDto,
  AddLocationRequest,
  UpdateLocationRequest,
  UpdateLiveLocationRequest,
} from '../types/account.types';

type Role = 'clients' | 'providers';

const LIST_KEYS: Record<Role, string> = {
  clients: 'client-locations',
  providers: 'provider-locations',
};

export const LOCATION_QUERY_KEYS = LIST_KEYS;

function pickList(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.locations)) return raw.locations;
  return [];
}

async function listLocations(role: Role): Promise<LocationDto[]> {
  const response = await apiClient.get(`/${role}/me/locations`);
  return pickList(response.data);
}

async function getPrimaryLocation(role: Role): Promise<LocationDto | null> {
  try {
    const response = await apiClient.get(`/${role}/me/locations/primary`);
    const data = response.data as any;
    // A client with no saved primary gets an empty object or 404 — both → null
    if (!data?.id) return null;
    return data as LocationDto;
  } catch (e: any) {
    if (e?.status === 404) return null;
    throw e;
  }
}

async function addLocation(role: Role, data: AddLocationRequest): Promise<LocationDto> {
  const response = await apiClient.post(`/${role}/me/locations`, data);
  return response.data as LocationDto;
}

async function updateLocation(
  role: Role,
  locationId: string,
  data: UpdateLocationRequest
): Promise<LocationDto> {
  const response = await apiClient.put(`/${role}/me/locations/${locationId}`, data);
  return response.data as LocationDto;
}

async function deleteLocation(role: Role, locationId: string): Promise<void> {
  await apiClient.delete(`/${role}/me/locations/${locationId}`);
}

async function updateLiveLocation(
  role: Role,
  data: UpdateLiveLocationRequest
): Promise<LocationDto> {
  const response = await apiClient.put(`/${role}/me/locations/live`, data);
  return response.data as LocationDto;
}

export const locationService = {
  // ── Client locations ───────────────────────────────────────────────────────
  getClientLocations: () => listLocations('clients'),
  getPrimaryClientLocation: () => getPrimaryLocation('clients'),
  addClientLocation: (data: AddLocationRequest) => addLocation('clients', data),
  updateClientLocation: (id: string, data: UpdateLocationRequest) =>
    updateLocation('clients', id, data),
  deleteClientLocation: (id: string) => deleteLocation('clients', id),
  // Live GPS ping — call on a throttled timer while the user has "on a job"
  // navigation active. Upserts: repeated PUTs create/update the live row.
  updateClientLiveLocation: (data: UpdateLiveLocationRequest) =>
    updateLiveLocation('clients', data),

  // ── Provider locations ─────────────────────────────────────────────────────
  getProviderLocations: () => listLocations('providers'),
  getPrimaryProviderLocation: () => getPrimaryLocation('providers'),
  addProviderLocation: (data: AddLocationRequest) => addLocation('providers', data),
  updateProviderLocation: (id: string, data: UpdateLocationRequest) =>
    updateLocation('providers', id, data),
  deleteProviderLocation: (id: string) => deleteLocation('providers', id),
  updateProviderLiveLocation: (data: UpdateLiveLocationRequest) =>
    updateLiveLocation('providers', data),
};
