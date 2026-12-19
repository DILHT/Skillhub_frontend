// __tests__/helpers/testWrappers.tsx
// Shared renderHook wrapper with a fresh QueryClient per call.
// Queries/mutations never retry so tests stay deterministic.

import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';

export function createQueryHarness() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });

  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);

  return { queryClient, wrapper };
}

export { renderHook, waitFor };

/** Render the hook, then wait for queries to settle (success or error). */
export async function renderSettled<Result>(hook: () => Result, opts?: { wrapper?: (n: { children: React.ReactNode }) => React.ReactElement }) {
  const utils = renderHook(hook, opts);
  await waitFor(() => {
    const r: any = utils.result.current;
    const loading = r?.isLoading ?? false;
    if (loading) throw new Error('still loading');
  });
  return utils;
}
