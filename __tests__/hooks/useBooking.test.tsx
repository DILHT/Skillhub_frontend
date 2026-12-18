// __tests__/hooks/useBooking.test.tsx
// useMyBookings pagination (offset-based, page size 20), role gating,
// create → confirm navigation, cancel + dispute invalidations.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { bookingService } from '../../src/service/bookingService';
import { authService } from '../../src/service/authService';
import { useNavigation } from '@react-navigation/native';
import { useBookingStore } from '../../src/store/bookingStore';
import { useAuthStore } from '../../src/store/authStore';
import {
  useMyBookings,
  useBookingDetail,
  useCreateBooking,
  useCancelBooking,
  useDisputeBooking,
  useUpgradeToBoth,
  invalidateAllBookingCaches,
} from '../../src/hooks/useBooking';
import { mockBookingRow, MOCK_PAGED } from '../helpers/mockFactories';

jest.mock('../../src/service/bookingService', () => ({
  bookingService: {
    getMyBookings: jest.fn(),
    getBookingById: jest.fn(),
    createBooking: jest.fn(),
    cancelBooking: jest.fn(),
    disputeBooking: jest.fn(),
    getBookingHistory: jest.fn(),
  },
}));
jest.mock('../../src/service/authService', () => ({
  authService: { changeMyRole: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: jest.fn(),
}));

const mockedBookings = bookingService as unknown as {
  getMyBookings: jest.Mock;
  getBookingById: jest.Mock;
  createBooking: jest.Mock;
  cancelBooking: jest.Mock;
  disputeBooking: jest.Mock;
  getBookingHistory: jest.Mock;
};
const mockedAuth = authService as unknown as { changeMyRole: jest.Mock };
const mockedNav = useNavigation as unknown as jest.Mock;

beforeEach(() => {
  useBookingStore.setState({ bookings: [] });
  useBookingStore.getState().clearDraft();
  useAuthStore.setState({ role: null, user: null, token: 'tok', isAuthenticated: true } as any);
});

describe('useMyBookings', () => {
  test('fetches page 1 with offset-based pagination (limit 20)', async () => {
    const page1 = MOCK_PAGED(
      Array.from({ length: 20 }, (_, i) => mockBookingRow({ id: `bk-${i}` })),
      25
    );
    const page2 = MOCK_PAGED(Array.from({ length: 5 }, (_, i) => mockBookingRow({ id: `bk-20-${i}` })), 25);
    mockedBookings.getMyBookings
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);

    const { queryClient, wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyBookings(undefined, { enabled: true }), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockedBookings.getMyBookings).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20, offset: 0 })
    );
    expect(result.current.bookings).toHaveLength(20);
    expect(result.current.total).toBe(25);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.bookings).toHaveLength(25));
    expect(mockedBookings.getMyBookings).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 20, offset: 20 })
    );
    await waitFor(() => expect(result.current.hasMore).toBe(false));
    expect(queryClient).toBeDefined();
  });

  test('stops paging on an empty page (never loops on a fixed offset)', async () => {
    mockedBookings.getMyBookings.mockResolvedValue(MOCK_PAGED([], 0));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyBookings(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(false);
    expect(mockedBookings.getMyBookings).toHaveBeenCalledTimes(1);
  });

  test('status filter is passed server-side (?status=)', async () => {
    mockedBookings.getMyBookings.mockResolvedValue(
      MOCK_PAGED([mockBookingRow({ id: 'bk-1', status: 'pending' })], 1)
    );
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyBookings('pending'), { wrapper });
    await waitFor(() => expect(result.current.bookings).toHaveLength(1));
    expect(mockedBookings.getMyBookings).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending', limit: 20, offset: 0 })
    );
  });

  test('disabled for provider-only accounts (CLIENT/BOTH-only endpoint)', async () => {
    useAuthStore.setState({ role: 'provider' } as any);
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyBookings(), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    // never fetches
    expect(mockedBookings.getMyBookings).not.toHaveBeenCalled();
    expect(result.current.bookings).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  test('enabled for BOTH accounts', async () => {
    useAuthStore.setState({ role: 'both' } as any);
    mockedBookings.getMyBookings.mockResolvedValue(MOCK_PAGED([mockBookingRow()], 1));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useMyBookings(), { wrapper });
    await waitFor(() => expect(result.current.bookings).toHaveLength(1));
    expect(mockedBookings.getMyBookings).toHaveBeenCalled();
  });
});

describe('useBookingDetail', () => {
  test('idle without an id — no call to /bookings/:id', async () => {
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useBookingDetail(undefined), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(mockedBookings.getBookingById).not.toHaveBeenCalled();
    expect(typeof result.current.refetch).toBe('function');
    void result.current;
  });

  test('fetches by id', async () => {
    mockedBookings.getBookingById.mockResolvedValue(mockBookingRow({ id: 'bk-9' }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useBookingDetail('bk-9'), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ id: 'bk-9' }));
  });
});

describe('useCreateBooking', () => {
  test('optimistically adds + invalidates + navigates to BookingConfirm', async () => {
    const navigate = jest.fn();
    mockedNav.mockReturnValue({ navigate });
    mockedBookings.createBooking.mockResolvedValue(mockBookingRow({ id: 'bk-new' }));

    const { queryClient, wrapper } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useCreateBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({
        serviceId: 'svc-1',
        scheduledDate: '2026-09-01',
        scheduledTime: '09:00',
        durationHours: 2,
        notes: 'hi',
        address: 'Lilongwe',
      });
    });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('BookingConfirm', { bookingId: 'bk-new' }));
    // optimistic local copy
    expect(useBookingStore.getState().bookings.map((b) => b.id)).toContain('bk-new');
    // draft cleared after success
    expect(useBookingStore.getState().draft.serviceId).toBe('');
    // list invalidated
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
  });
});

describe('useCancelBooking', () => {
  test('passes id + reason through and busts BOTH list caches', async () => {
    mockedBookings.cancelBooking.mockResolvedValue(mockBookingRow({ id: 'bk-1', status: 'cancelled' as never }));
    const { queryClient, wrapper } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useCancelBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ bookingId: 'bk-1', reason: 'Found someone else' });
    });
    await waitFor(() => expect(mockedBookings.cancelBooking).toHaveBeenCalledWith('bk-1', 'Found someone else'));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['provider-bookings'] });
  });

  test('empty reasons are rejected server-side — hook surfaces the error', async () => {
    mockedBookings.cancelBooking.mockRejectedValue(new Error('A cancellation reason is required.'));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useCancelBooking(), { wrapper });
    await act(async () => {
      result.current.mutate({ bookingId: 'bk-1', reason: '  ' });
    });
    await waitFor(() =>
      expect(result.current.error?.message).toBe('A cancellation reason is required.')
    );
  });
});

describe('useDisputeBooking', () => {
  test('raises a dispute (no body) and invalidates caches', async () => {
    mockedBookings.disputeBooking.mockResolvedValue(mockBookingRow({ id: 'bk-1' }));
    const { queryClient, wrapper } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useDisputeBooking(), { wrapper });
    await act(async () => {
      result.current.mutate('bk-1');
    });
    await waitFor(() => expect(mockedBookings.disputeBooking).toHaveBeenCalledWith('bk-1'));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['provider-bookings'] });
  });
});

describe('useUpgradeToBoth', () => {
  test('role change to "both" flips the store and refreshes bookings', async () => {
    mockedAuth.changeMyRole.mockResolvedValue({ id: 'u1', role: 'both' });
    const { queryClient, wrapper } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useUpgradeToBoth(), { wrapper });

    await act(async () => {
      result.current.mutate();
    });
    await waitFor(() => expect(mockedAuth.changeMyRole).toHaveBeenCalledWith('both'));
    await waitFor(() => expect(useAuthStore.getState().role).toBe('both'));
    expect(useAuthStore.getState().user?.role).toBe('both');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
  });
});

describe('invalidateAllBookingCaches', () => {
  test('prefix-invalidates both booking roots', () => {
    const { queryClient } = createQueryHarness();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    invalidateAllBookingCaches(queryClient);
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['provider-bookings'] });
  });
});
