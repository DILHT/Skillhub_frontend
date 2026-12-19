// __tests__/hooks/useProviderProfile.test.tsx
// Provider profile read, create/update invalidation and the optimistic
// "Available now" toggle with rollback on failure.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { providerService } from '../../src/service/providerService';
import { useProviderProfile, useCreateProfile, useSetAvailabilityNow } from '../../src/hooks/useProviderProfile';

jest.mock('../../src/service/providerService', () => ({
  providerService: {
    getMyProviderProfile: jest.fn(),
    createProfile: jest.fn(),
    updateProfile: jest.fn(),
    setAvailabilityNow: jest.fn(),
  },
}));

const mocked = providerService as unknown as {
  getMyProviderProfile: jest.Mock;
  createProfile: jest.Mock;
  updateProfile: jest.Mock;
  setAvailabilityNow: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

const PROFILE = {
  id: 'pp-1',
  userId: 'u-1',
  badgeVerified: true,
  averageRating: 4.5,
  isAvailableNow: false,
  acceptsRemote: true,
};

describe('useProviderProfile', () => {
  test('exposes hasProfile so the screens can route to the setup form', async () => {
    mocked.getMyProviderProfile.mockResolvedValue({ hasProfile: false });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderProfile(), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ hasProfile: false }));
  });

  test('a filled profile exposes profile data', async () => {
    mocked.getMyProviderProfile.mockResolvedValue({ hasProfile: true, profile: PROFILE });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderProfile(), { wrapper });
    await waitFor(() => expect(result.current.data?.profile).toMatchObject({ id: 'pp-1' }));
  });
});

describe('useSetAvailabilityNow', () => {
  test('optimistically flips the cached profile, then reconciles with the server', async () => {
    mocked.getMyProviderProfile.mockResolvedValue({ hasProfile: true, profile: PROFILE });
    mocked.setAvailabilityNow.mockImplementation(async (v: boolean) => ({ ...PROFILE, isAvailableNow: v }));

    const { queryClient, wrapper } = createQueryHarness();
    const { result } = renderHook(() => useSetAvailabilityNow(), { wrapper });

    // Prime the cache with the current profile
    queryClient.setQueryData(['provider-profile', 'me'], { hasProfile: true, profile: PROFILE });

    await act(async () => {
      result.current.mutate(true);
    });
    await waitFor(() => expect(mocked.setAvailabilityNow).toHaveBeenCalledWith(true));

    const cached = queryClient.getQueryData(['provider-profile', 'me']) as { profile?: { isAvailableNow?: boolean } };
    expect(cached.profile?.isAvailableNow).toBe(true);
  });

  test('rolls back the optimistic update when the server rejects', async () => {
    mocked.getMyProviderProfile.mockResolvedValue({ hasProfile: true, profile: PROFILE });
    mocked.setAvailabilityNow.mockRejectedValue(new Error('offline'));

    const { queryClient, wrapper } = createQueryHarness();
    queryClient.setQueryData(['provider-profile', 'me'], { hasProfile: true, profile: PROFILE });

    const { result } = renderHook(() => useSetAvailabilityNow(), { wrapper });
    await act(async () => {
      result.current.mutate(true);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    // onSettled invalidates → the query refetches from the (mocked) source of truth
    await waitFor(() => expect(mocked.getMyProviderProfile).toHaveBeenCalled());
    const cached = queryClient.getQueryData(['provider-profile', 'me']) as { profile?: { isAvailableNow?: boolean } };
    expect(cached.profile?.isAvailableNow).toBe(false); // server value won the rollback
  });
});

describe('useCreateProfile', () => {
  test('creates the profile and invalidates the me-key', async () => {
    mocked.createProfile.mockResolvedValue(PROFILE);
    const { queryClient, wrapper } = createQueryHarness();
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useCreateProfile(), { wrapper });
    await act(async () => {
      result.current.mutate({ headline: 'Handyman', yearsOfExperience: 5 });
    });
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['provider-profile', 'me'] }));
  });
});
