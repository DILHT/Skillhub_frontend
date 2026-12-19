// __tests__/hooks/useProviderBookings.test.tsx
// Incoming bookings pagination, the accept/decline/start/complete/cancel
// mutations with their invalidation behaviour.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { providerService } from '../../src/service/providerService';
import { mockProviderBookingRow, MOCK_PAGED } from '../helpers/mockFactories';
import {
  useIncomingBookings,
  useProviderBookingDetail,
  useAcceptBooking,
  useDeclineBooking,
  useStartBooking,
  useCompleteBooking,
  useProviderCancelBooking,
} from '../../src/hooks/useProviderBookings';

jest.mock('../../src/service/providerService', () => ({
  providerService: {
    getIncomingBookings: jest.fn(),
    getBookingById: jest.fn(),
    acceptBooking: jest.fn(),
    declineBooking: jest.fn(),
    startBooking: jest.fn(),
    completeBooking: jest.fn(),
    providerCancelBooking: jest.fn(),
    searchProviders: jest.fn(),
    getUserPublic: jest.fn(),
    getMyServices: jest.fn(),
  },
}));

const mocked = providerService as unknown as {
  getIncomingBookings: jest.Mock;
  getBookingById: jest.Mock;
  acceptBooking: jest.Mock;
  declineBooking: jest.Mock;
  startBooking: jest.Mock;
  completeBooking: jest.Mock;
  providerCancelBooking: jest.Mock;
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useIncomingBookings', () => {
  test('pages the incoming list with offset pagination (page size 20)', async () => {
    const p1 = MOCK_PAGED(Array.from({ length: 20 }, (_, i) => mockProviderBookingRow({ id: `i-${i}` })), 22);
    const p2 = MOCK_PAGED(Array.from({ length: 2 }, (_, i) => mockProviderBookingRow({ id: `i-20-${i}` })), 22);
    mocked.getIncomingBookings.mockResolvedValueOnce(p1).mockResolvedValueOnce(p2);

    const { queryClient, wrapper } = createQueryHarness();
    const { result } = renderHook(() => useIncomingBookings(undefined, { enabled: true }), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mocked.getIncomingBookings).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20, offset: 0 })
    );
    expect(result.current.bookings).toHaveLength(20);
    expect(result.current.total).toBe(22);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.bookings).toHaveLength(22));
    expect(mocked.getIncomingBookings).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 20, offset: 20 })
    );
    await waitFor(() => expect(result.current.hasMore).toBe(false));
    expect(queryClient).toBeDefined();
  });

  test('passes the ?status= filter server-side', async () => {
    mocked.getIncomingBookings.mockResolvedValue(
      MOCK_PAGED([mockProviderBookingRow({ status: 'pending' })], 1)
    );
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useIncomingBookings('pending'), { wrapper });
    await waitFor(() => expect(result.current.bookings).toHaveLength(1));
    expect(mocked.getIncomingBookings).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending', limit: 20, offset: 0 })
    );
  });

  test('can be deferred via enabled: false (tab-level lazy load)', async () => {
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useIncomingBookings(undefined, { enabled: false }), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(mocked.getIncomingBookings).not.toHaveBeenCalled();
    expect(result.current.bookings).toEqual([]);
    void result.current;
  });

  test('empty page → no further page (stop condition)', async () => {
    mocked.getIncomingBookings.mockResolvedValue(MOCK_PAGED([], 3));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useIncomingBookings(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(false);
    expect(mocked.getIncomingBookings).toHaveBeenCalledTimes(1);
  });
});

describe('useProviderBookingDetail', () => {
  test('fetches a single booking that may sit outside the list pages', async () => {
    mocked.getBookingById.mockResolvedValue(mockProviderBookingRow({ id: 'bk-outside', status: 'accepted' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderBookingDetail('bk-outside'), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ id: 'bk-outside' }));
    expect(mocked.getBookingById).toHaveBeenCalledWith('bk-outside');
  });

  test('idle without an id', async () => {
    const { wrapper } = createQueryHarness();
    renderHook(() => useProviderBookingDetail(undefined), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(mocked.getBookingById).not.toHaveBeenCalled();
  });
});

describe('action mutations', () => {
  test('accept invalidates the detail key and both list roots', async () => {
    mocked.acceptBooking.mockResolvedValue(mockProviderBookingRow({ status: 'accepted' }));
    const { queryClient, wrapper } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useAcceptBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ id: 'bk-1', data: undefined });
    });
    await waitFor(() => expect(mocked.acceptBooking).toHaveBeenCalledWith('bk-1', undefined));
    // detail key + both list roots invalidated
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['provider-bookings', 'detail', 'bk-1'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['provider-bookings'] });
  });

  test('accept with quotedPrice (negotiable services) passes the quote through', async () => {
    mocked.acceptBooking.mockResolvedValue(mockProviderBookingRow({ status: 'accepted', quotedPrice: 42000 }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useAcceptBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ id: 'bk-1', data: { quotedPrice: 42000, providerNotes: 'quote' } });
    });
    await waitFor(() =>
      expect(mocked.acceptBooking).toHaveBeenCalledWith('bk-1', { quotedPrice: 42000, providerNotes: 'quote' })
    );
  });

  test('decline passes an optional reason', async () => {
    mocked.declineBooking.mockResolvedValue(mockProviderBookingRow({ status: 'declined' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useDeclineBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ id: 'bk-1', data: { reason: 'Too far' } });
    });
    await waitFor(() => expect(mocked.declineBooking).toHaveBeenCalledWith('bk-1', { reason: 'Too far' }));
  });

  test('start sends just the id — no body anywhere', async () => {
    mocked.startBooking.mockResolvedValue(mockProviderBookingRow({ status: 'in_progress' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useStartBooking(), { wrapper });
    await act(async () => {
      result.current.mutate('bk-1');
    });
    await waitFor(() => expect(mocked.startBooking).toHaveBeenCalledWith('bk-1'));
  });

  test('complete sends optional providerNotes', async () => {
    mocked.completeBooking.mockResolvedValue(mockProviderBookingRow({ status: 'completed' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useCompleteBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ id: 'bk-1', data: { providerNotes: 'All done' } });
    });
    await waitFor(() =>
      expect(mocked.completeBooking).toHaveBeenCalledWith('bk-1', { providerNotes: 'All done' })
    );
  });

  test('provider cancel requires the reason in the payload', async () => {
    mocked.providerCancelBooking.mockResolvedValue(mockProviderBookingRow({ status: 'cancelled' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useProviderCancelBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ id: 'bk-1', reason: 'Emergency' });
    });
    await waitFor(() =>
      expect(mocked.providerCancelBooking).toHaveBeenCalledWith('bk-1', { reason: 'Emergency' })
    );
  });

  test('a 409 invalid transition surfaces in the error state', async () => {
    mocked.startBooking.mockRejectedValue(Object.assign(new Error('Booking is not accepted'), { status: 409 }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useStartBooking(), { wrapper });
    await act(async () => {
      result.current.mutate('bk-1');
    });
    await waitFor(() => expect(result.current.error?.message).toBe('Booking is not accepted'));
  });
});
