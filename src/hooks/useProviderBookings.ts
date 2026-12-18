// src/hooks/useProviderBookings.ts
// Wire-up for the provider-side booking endpoints:
//   GET  /bookings/provider/incoming   (paginated, ?status= filter)
//   GET  /bookings/:id                 (participant-only detail view)
//   PATCH /bookings/:id/accept|decline|start|complete|provider-cancel

import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { providerService, ProviderBookingStatus } from '../service/providerService';
import { invalidateAllBookingCaches } from './useBooking';

const KEYS = {
  // Root key — invalidating it invalidates every filtered list and detail too
  // (matches by prefix: ['provider-bookings'], ['provider-bookings', <status>],
  // and ['provider-bookings', 'detail', <id>] all share the root segment).
  all:      ['provider-bookings'] as const,
  filtered: (status?: ProviderBookingStatus) =>
    ['provider-bookings', status ?? 'all'] as const,
  detail:   (id: string) => ['provider-bookings', 'detail', id] as const,
};

// GET /bookings/provider/incoming is paginated on the backend (default limit
// 20), so page here rather than asking for limit: 50 and losing anything past it.
const PAGE_SIZE = 20;

// Incoming bookings list, with optional server-side status filter
// (?status= on GET /bookings/provider/incoming) and an enabled override so
// screens can defer fetching (e.g. the Bookings tab only loads the incoming
// side when the user is actually looking at it).
export function useIncomingBookings(
  status?: ProviderBookingStatus,
  opts?: { enabled?: boolean },
) {
  const query = useInfiniteQuery({
    queryKey: KEYS.filtered(status),
    queryFn: ({ pageParam }) =>
      providerService.getIncomingBookings({ status, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      // An empty page would repeat the same offset forever — stop there
      if (lastPage.bookings.length === 0) return undefined;
      const fetched = allPages.reduce((n, p) => n + p.bookings.length, 0);
      // Same offset semantics as the client list: next offset = rows fetched so far
      return fetched < lastPage.total ? fetched : undefined;
    },
    enabled: opts?.enabled ?? true,
    staleTime: 60 * 1000,
  });

  const bookings = query.data ? query.data.pages.flatMap((page) => page.bookings) : [];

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

// Single booking via GET /bookings/:id (participant check is server-side).
// The provider detail screen no longer reads from the list cache — a booking
// outside the first pages or filtered out must still open.
export function useProviderBookingDetail(id: string | undefined) {
  return useQuery({
    queryKey: KEYS.detail(id ?? ''),
    queryFn: () => providerService.getBookingById(id!),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

// pending → accepted. AcceptBookingRequest: quotedPrice (the backend marks it
// required for negotiable-priced services) + providerNotes, both optional.
export function useAcceptBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data?: { quotedPrice?: number; providerNotes?: string };
    }) => providerService.acceptBooking(id, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      invalidateAllBookingCaches(qc);
    },
  });
}

// pending → declined. DeclineBookingRequest: reason (optional, max 500).
export function useDeclineBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data?: { reason?: string } }) =>
      providerService.declineBooking(id, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      invalidateAllBookingCaches(qc);
    },
  });
}

// accepted → in_progress. No body.
export function useStartBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => providerService.startBooking(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      invalidateAllBookingCaches(qc);
    },
  });
}

// in_progress → completed. CompleteBookingRequest: providerNotes (max 1000).
export function useCompleteBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data?: { providerNotes?: string };
    }) => providerService.completeBooking(id, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      invalidateAllBookingCaches(qc);
    },
  });
}

// pending/accepted → cancelled (provider-initiated).
// CancelBookingRequest requires a non-empty reason (max 500).
export function useProviderCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      providerService.providerCancelBooking(id, { reason }),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      invalidateAllBookingCaches(qc);
    },
  });
}
