// src/hooks/useDiscovery.ts
// Wire-up for the Nearby discovery screen against the public provider-search
// endpoints. Infinite query + the per-provider identity enrichment that the
// search payload lacks (name/photo come from GET /users/:id/public).

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  providerService,
  ProviderSearchFilters,
  PublicUserCard,
} from '../service/providerService';

const PAGE_SIZE = 12;

export function useProviderSearch(filters: ProviderSearchFilters, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: ['provider-search', filters],
    queryFn: ({ pageParam }) =>
      providerService.searchProviders({ ...filters, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.profiles.length === 0) return undefined;
      const fetched = allPages.reduce((n, p) => n + p.profiles.length, 0);
      return fetched < lastPage.total ? fetched : undefined;
    },
    enabled,
    staleTime: 60 * 1000,
  });

  const profiles = query.data ? query.data.pages.flatMap((p) => p.profiles) : [];

  return {
    profiles,
    hasMore: Boolean(query.hasNextPage) && !query.isFetchingNextPage,
    isLoadingMore: query.isFetchingNextPage,
    isLoading: query.isLoading,
    isRefreshing: query.isRefetching && !query.isLoading,
    isError: query.isError,
    error: query.error as { message?: string } | null,
    refetch: query.refetch,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
    },
  };
}

// Identity fragment for one provider card (public endpoint, role-controlled
// server-side — safe for any signed-in user).
export function useProviderUserCard(userId: string | undefined) {
  return useQuery({
    queryKey: ['user-public', userId],
    queryFn: async (): Promise<PublicUserCard> => providerService.getUserPublic(userId!),
    enabled: !!userId,
    staleTime: 10 * 60 * 1000, // names/photos barely change — long freshness
    retry: false,
  });
}
