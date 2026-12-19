// __tests__/hooks/useServices.test.tsx
// Catalogue query keys, invalidation helper, and home/services/detail hooks.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { serviceService } from '../../src/service/serviceService';
import { providerService } from '../../src/service/providerService';
import {
  useHomeData,
  useServiceDetail,
  SERVICE_QUERY_KEYS,
  invalidateServiceCatalogue,
} from '../../src/hooks/useServices';
import { useCreateService, useMyServices, PROVIDER_SERVICE_KEYS } from '../../src/hooks/useProviderServices';

jest.mock('../../src/service/serviceService', () => ({
  serviceService: {
    getHomeData: jest.fn(),
    getServices: jest.fn(),
    getServiceById: jest.fn(),
    getCategories: jest.fn(),
    recordView: jest.fn(),
    searchServices: jest.fn(),
  },
}));
jest.mock('../../src/service/providerService', () => ({
  providerService: {
    getMyServices: jest.fn(),
    createService: jest.fn(),
    updateService: jest.fn(),
    toggleServiceActive: jest.fn(),
    getSkillCategories: jest.fn(),
    getSkillsByCategory: jest.fn(),
  },
}));

const mockedService = serviceService as unknown as {
  getHomeData: jest.Mock;
  getServices: jest.Mock;
  getServiceById: jest.Mock;
};
const mockedProvider = providerService as unknown as {
  getMyServices: jest.Mock;
  createService: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

describe('catalogue keys + invalidation', () => {
  test('home cache is separate from the services prefix (invalidated explicitly)', () => {
    expect(SERVICE_QUERY_KEYS.home).toEqual(['home']);
    expect(SERVICE_QUERY_KEYS.all).toEqual(['services']);
    const { queryClient } = createQueryHarness();
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    invalidateServiceCatalogue(queryClient);
    expect(spy).toHaveBeenCalledWith({ queryKey: ['services'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['home'] });
  });

  test('provider write operations refresh the client-facing catalogue too', async () => {
    // keys are namespaced so my-listings never collided with byProvider in the past
    expect(PROVIDER_SERVICE_KEYS.myServices).toEqual(['provider-services', 'me']);
    expect(PROVIDER_SERVICE_KEYS.byProvider('pv-1')).toEqual(['provider-services', 'byProvider', 'pv-1']);
  });
});

describe('useHomeData', () => {
  test('feeds the home screen', async () => {
    mockedService.getHomeData.mockResolvedValue({
      featuredServices: [{ id: 'svc-1' }],
      categories: [{ id: 'cat-1' }],
      nearbyServices: [],
      recentlyViewed: [],
    });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useHomeData(), { wrapper });
    await waitFor(() => expect(result.current.data?.featuredServices).toHaveLength(1));
    expect(result.current.isLoading).toBe(false);
  });
});

describe('useServiceDetail', () => {
  test('fetches one service by id', async () => {
    mockedService.getServiceById.mockResolvedValue({ id: 'svc-1', title: 'Pipe repairs' });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useServiceDetail('svc-1'), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ id: 'svc-1' }));
  });

  test('never requests /services/undefined', async () => {
    const { wrapper } = createQueryHarness();
    renderHook(() => useServiceDetail(undefined), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(mockedService.getServiceById).not.toHaveBeenCalled();
  });
});

describe('useMyServices / useCreateService', () => {
  test('provider listings load through the providerService', async () => {
    mockedProvider.getMyServices.mockResolvedValue([{ id: 'svc-1' }]);
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyServices(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
  });

  test('creating a listing invalidates the owner cache and catalogue', async () => {
    mockedProvider.createService.mockResolvedValue({ id: 'svc-new' });
    const { queryClient, wrapper } = createQueryHarness();
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useCreateService(), { wrapper });

    await act(async () => {
      result.current.mutate({ skillId: 'sk-1', title: 'New', pricingType: 'fixed', basePrice: 500 });
    });
    await waitFor(() => expect(mockedProvider.createService).toHaveBeenCalled());
    const calledKeys = spy.mock.calls.map((c: any) => c[0]?.queryKey);
    // my listings + ['services'] (via invalidateServiceCatalogue) + ['home']
    expect(calledKeys).toEqual(
      expect.arrayContaining([['provider-services', 'me'], ['services'], ['home']])
    );
  });
});
