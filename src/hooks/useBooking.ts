// src/hooks/useBooking.ts

import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BookingStackParamList } from '../navigation/AppNavigator';
import { bookingService } from '../service/bookingService';
import { authService } from '../service/authService';
import { useAuthStore } from '../store/authStore';
import { useBookingStore } from '../store/bookingStore';
import {
  Booking,
  BookingStatus,
  CreateBookingRequest,
} from '../types/booking.types';

const BOOKING_KEYS = {
  all: ['bookings'] as const,
  detail: (id: string) => ['bookings', id] as const,
};

// Page size for GET /bookings/my. The backend defaults to 20 per request —
// without explicit paging a user's 21st booking simply never loads.
const PAGE_SIZE = 20;

const BOOKING_ROOT_KEYS = [
  ['bookings'],
  ['provider-bookings'],
] as const;

export function invalidateAllBookingCaches(qc: ReturnType<typeof useQueryClient>) {
  BOOKING_ROOT_KEYS.forEach((key) => {
    qc.invalidateQueries({ queryKey: key });
  });
}

// Fetch bookings for the logged-in user, page by page, optionally filtered
// server-side (?status= — one of the backend's BookingQueryDto filters).
// The backend's GET /bookings/my is CLIENT/BOTH only — a provider-only
// account gets a 403, so the caller must keep this disabled for them.
// Filtering here (rather than client-side) matters because the list is
// server-paginated: a page-1-only client-side filter would show "no pending
// bookings" even when pending bookings exist on page 2.
export function useMyBookings(
  status?: BookingStatus,
  opts?: { enabled?: boolean },
) {
  const role = useAuthStore((s) => s.role);
  const canBookAsClient = role !== 'provider';
  const query = useInfiniteQuery({
    queryKey: ['bookings', status ?? 'all'],
    queryFn: ({ pageParam }) =>
      bookingService.getMyBookings({ status, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      // An empty page would repeat the same offset forever — stop there
      if (lastPage.bookings.length === 0) return undefined;
      const fetched = allPages.reduce((n, p) => n + p.bookings.length, 0);
      // Backend pageParam semantics: offset into the full result set
      return fetched < lastPage.total ? fetched : undefined;
    },
    enabled: opts?.enabled ?? canBookAsClient,
    staleTime: 2 * 60 * 1000,
  });

  // Flattened view for screens — pages are transparent to them
  const bookings = query.data
    ? query.data.pages.flatMap((page: { bookings: Booking[] }) => page.bookings)
    : [];

  return {
    bookings,
    total: query.data?.pages[0]?.total ?? bookings.length,
    hasMore: Boolean(query.hasNextPage) && !query.isFetchingNextPage,
    isLoadingMore: query.isFetchingNextPage,
    isLoading: query.isLoading,
    isRefreshing: query.isRefetching && !query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) {
        query.fetchNextPage();
      }
    },
  };
}

// provider → both. Persists on the backend, flips the store role, and
// invalidates the bookings queries so the list fetches immediately after.
export function useUpgradeToBoth() {
  const queryClient = useQueryClient();
  const setRole = useAuthStore((s) => s.setRole);
  return useMutation({
    mutationFn: () => authService.changeMyRole('both'),
    onSuccess: () => {
      setRole('both');
      queryClient.invalidateQueries({ queryKey: BOOKING_KEYS.all });
    },
  });
}

// Fetch a single booking's full detail
export function useBookingDetail(id: string | undefined) {
  return useQuery({
    queryKey: BOOKING_KEYS.detail(id ?? ''),
    queryFn: () => bookingService.getBookingById(id!),
    enabled: !!id,
  });
}

// Create a new booking — called from BookingScreen
export function useCreateBooking() {
  const queryClient = useQueryClient();
  const navigation = useNavigation<NativeStackNavigationProp<BookingStackParamList>>();
  const { addBooking, clearDraft } = useBookingStore();

  return useMutation({
    mutationFn: (data: CreateBookingRequest) => bookingService.createBooking(data),

    onSuccess: (newBooking) => {
      // 1. Add to local store immediately (optimistic)
      addBooking(newBooking);

      // 2. Invalidate bookings list so it refetches from API
      queryClient.invalidateQueries({ queryKey: BOOKING_KEYS.all });

      // 3. Clear the draft — booking is done
      clearDraft();

      // 4. Navigate to the confirmation screen
      navigation.navigate('BookingConfirm', { bookingId: newBooking.id });
    },
  });
}

// Cancel a booking — client. The backend's CancelBookingRequest requires a
// non-empty reason (max 500) — passed through to PATCH /bookings/:id/cancel.
export function useCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookingId, reason }: { bookingId: string; reason: string }) =>
      bookingService.cancelBooking(bookingId, reason),
    // Status flips affect both sides of a BOTH-role account and every
    // detail/history view, so wipe both caches (prefix-matched).
    onSuccess: (_data, _vars) => {
      BOOKING_ROOT_KEYS.forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      );
    },
  });
}

// Raise a dispute — client, when status is accepted or in_progress.
// PATCH /bookings/:id/dispute takes no body on the backend.
export function useDisputeBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) => bookingService.disputeBooking(bookingId),
    onSuccess: () => {
      BOOKING_ROOT_KEYS.forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      );
    },
  });
}

// Status-change timeline for one booking. History only grows and is rarely
// worth refetching: mark it fresh for the session. A 404 (pre-dispute-era
// backend) or any failure resolves to an empty list — the detail screen
// simply hides the timeline section.
export function useBookingHistory(bookingId: string | undefined) {
  return useQuery({
    queryKey: [...BOOKING_KEYS.detail(bookingId ?? ''), 'history'],
    queryFn: () => bookingService.getBookingHistory(bookingId!),
    enabled: !!bookingId,
    staleTime: Infinity,
    retry: false,
    placeholderData: [] as Awaited<ReturnType<typeof bookingService.getBookingHistory>>,
  });
}