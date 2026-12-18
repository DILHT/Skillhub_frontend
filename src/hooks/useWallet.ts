// src/hooks/useWallet.ts
//
// Key factory for the wallet domain. The wallet screens still call useQuery
// directly (kept for backward-compat — see the comments on each hook), but the
// hooks below are the blessed path for anything new: single key definitions,
// consistent invalidation of balance + ledger + payment-requests together.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { walletService } from '../service/walletService';
import { Escrow } from '../types/wallet.types';

export const WALLET_QUERY_KEYS = {
  all: ['wallet'] as const,
  balance: ['wallet-balance'] as const,
  transactions: ['wallet-transactions'] as const,
  paymentRequests: ['wallet-payment-requests'] as const,
};

// Anything that moves money has to bust balance + ledger (separate cache
// entries with 30s / 60s staleTime) so the user never returns from a
// successful top-up to their previous balance.
export function invalidateWallet(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: WALLET_QUERY_KEYS.balance });
  qc.invalidateQueries({ queryKey: WALLET_QUERY_KEYS.transactions });
}

// Paginated transactions with optional server-side filters (?type=/?status=).
// New code should use this; WALLET_QUERY_KEYS.transactions stays for the
// screens that already use the plain-array alias.
export const TRANSACTIONS_KEYS = {
  all: ['wallet-transactions-paged'] as const,
};

export function useWalletTransactionsPaged(params?: {
  type?: string;
  status?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: [...TRANSACTIONS_KEYS.all, params],
    queryFn: () => walletService.getTransactionsPaged(params),
    staleTime: 60 * 1000,
  });
}

// GET /wallets/me/payment-requests — deposit/withdrawal history with real
// statuses (PENDING until an admin approves — surface that honestly).
export function usePaymentRequests(params?: { type?: string; status?: string }) {
  return useQuery({
    queryKey: [...WALLET_QUERY_KEYS.paymentRequests, params],
    queryFn: () => walletService.getPaymentRequests({ ...params, limit: 50 }),
    staleTime: 30 * 1000,
  });
}

// PATCH /wallets/me/payment-requests/:id/cancel — pending only
export function useCancelPaymentRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => walletService.cancelPaymentRequest(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: WALLET_QUERY_KEYS.paymentRequests });
      qc.invalidateQueries({ queryKey: WALLET_QUERY_KEYS.balance });
    },
  });
}

// GET /wallets/escrow/booking/:bookingId — escrow state for one booking;
// null = no escrow created yet (pre-payment), never an error state.
export const ESCROW_KEYS = {
  booking: (bookingId: string) => ['wallet-escrow', bookingId] as const,
};

export function useEscrowForBooking(bookingId: string | undefined) {
  return useQuery({
    queryKey: ESCROW_KEYS.booking(bookingId ?? ''),
    queryFn: async (): Promise<Escrow | null> =>
      bookingId ? walletService.getEscrowForBooking(bookingId) : null,
    enabled: !!bookingId,
    staleTime: 60 * 1000,
    retry: false,
  });
}
