// __tests__/hooks/useDiscovery.test.tsx
// Provider discovery: infinite search + per-provider public-card enrichment.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { providerService } from '../../src/service/providerService';
import { useProviderSearch, useProviderUserCard } from '../../src/hooks/useDiscovery';

jest.mock('../../src/service/providerService', () => ({
  providerService: {
    searchProviders: jest.fn(),
    getUserPublic: jest.fn(),
  },
}));

const mocked = providerService as unknown as {
  searchProviders: jest.Mock;
  getUserPublic: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

describe('useProviderSearch', () => {
  test('pages the public provider search (page size 12, offset semantics)', async () => {
    const page1 = { profiles: Array.from({ length: 12 }, (_, i) => ({ id: `p-${i}` })), total: 15 };
    const page2 = { profiles: [{ id: 'p-99' }], total: 15 };
    mocked.searchProviders.mockResolvedValueOnce(page1).mockResolvedValueOnce(page2);

    const { queryClient, wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderSearch({ query: 'plumber', isAvailableNow: true }), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mocked.searchProviders).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: 'plumber', isAvailableNow: true, limit: 12, offset: 0 })
    );
    expect(result.current.profiles).toHaveLength(12);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.profiles).toHaveLength(13));
    expect(mocked.searchProviders).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 12, offset: 12 })
    );
    await waitFor(() => expect(result.current.hasMore).toBe(false));
    expect(queryClient).toBeDefined();
  });

  test('filter objects are part of the cache key — each fetches its own page', async () => {
    mocked.searchProviders.mockImplementation(async (filters: any) => ({
      profiles: [{ id: `avail-${filters.isAvailableNow}-badge-${filters.badgeVerified}` }],
      total: 1,
    }));
    const { wrapper } = createQueryHarness();
    const { result: r1 } = renderHook(() => useProviderSearch({ isAvailableNow: true }, true), { wrapper });
    const { result: r2 } = renderHook(() => useProviderSearch({ badgeVerified: true }, true), { wrapper });
    await waitFor(() => expect(r1.current.isLoading).toBe(false));
    await waitFor(() => expect(r2.current.isLoading).toBe(false));
    expect(r1.current.profiles[0]).toMatchObject({ id: 'avail-true-badge-undefined' });
    expect(r2.current.profiles[0]).toMatchObject({ id: 'avail-undefined-badge-true' });
  });

  test('exposes errors for the screen to show', async () => {
    mocked.searchProviders.mockRejectedValue(Object.assign(new Error('offline'), { isNetworkError: true }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderSearch({}, true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('offline');
  });
});

describe('useProviderUserCard', () => {
  test('fetches the public identity fragment for one provider', async () => {
    mocked.getUserPublic.mockResolvedValue({ id: 'u-9', fullName: 'Grace Gondwe', isOnline: true });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderUserCard('u-9'), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ fullName: 'Grace Gondwe' }));
    expect(mocked.getUserPublic).toHaveBeenCalledWith('u-9');
  });

  test('never fetches without a userId', async () => {
    const { wrapper } = createQueryHarness();
    renderHook(() => useProviderUserCard(undefined), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(mocked.getUserPublic).not.toHaveBeenCalled();
  });

  test('failure resolves to an error card state (retry: false on this query)', async () => {
    mocked.getUserPublic.mockRejectedValue(new Error('404'));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderUserCard('u-missing'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    // react-query default retry is 3 in prod config; this hook disables it
    expect(mocked.getUserPublic).toHaveBeenCalledTimes(1);
  });
});
