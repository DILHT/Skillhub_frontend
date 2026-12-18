// src/hooks/useSubscriptions.ts
// Provider plan/subscription wiring. Consumed as soon as a subscription/
// paywall screen lands (see handover report — the screen doesn't exist yet).

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subscriptionService } from '../service/subscriptionService';
import type { SubscriptionPlan } from '../types/subscription.types';

export const SUBSCRIPTION_QUERY_KEYS = {
  all: ['subscriptions'] as const,
  plans: ['subscriptions', 'plans'] as const,
  me: ['subscriptions', 'me'] as const,
};

// GET /subscriptions/plans — requires a JWT on production (401 unauthenticated,
// verified live 2026-12-18), so only mount this for signed-in users.
export function useSubscriptionPlans(enabled = true) {
  return useQuery({
    queryKey: SUBSCRIPTION_QUERY_KEYS.plans,
    queryFn: () => subscriptionService.getPlans(),
    enabled,
    staleTime: 10 * 60 * 1000, // plan pricing rarely changes
  });
}

// GET /subscriptions/plans/:plan
export function useSubscriptionPlan(plan: SubscriptionPlan | undefined) {
  return useQuery({
    queryKey: [...SUBSCRIPTION_QUERY_KEYS.plans, plan],
    queryFn: () => subscriptionService.getPlan(plan!),
    enabled: !!plan,
    staleTime: 10 * 60 * 1000,
  });
}

// GET /subscriptions/me — null when the provider has never subscribed.
export function useMySubscription(enabled = true) {
  return useQuery({
    queryKey: SUBSCRIPTION_QUERY_KEYS.me,
    queryFn: () => subscriptionService.getMySubscription(),
    enabled,
    retry: false,
  });
}

// POST /subscriptions/me — charges the wallet. Success bumps the subscription
// cache AND the wallet balance (the debit is a real wallet transaction).
export function useSubscribe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (plan: SubscriptionPlan) => subscriptionService.subscribe({ plan }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUBSCRIPTION_QUERY_KEYS.all });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.invalidateQueries({ queryKey: ['wallet-balance'] });
      qc.invalidateQueries({ queryKey: ['provider-profile'] });
    },
  });
}

// DELETE /subscriptions/me — stays active until period end
export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => subscriptionService.cancelSubscription(),
    onSuccess: (updated) => {
      qc.setQueryData(SUBSCRIPTION_QUERY_KEYS.me, updated);
    },
  });
}

// PATCH /subscriptions/me/auto-renew { autoRenew }
export function useToggleAutoRenew() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (autoRenew: boolean) => subscriptionService.toggleAutoRenew(autoRenew),
    onSuccess: (updated) => {
      qc.setQueryData(SUBSCRIPTION_QUERY_KEYS.me, updated);
    },
  });
}

// Small helper for gate checks: active or grace period → listing allowed
export function isSubscriptionActive(
  sub: { status?: string; currentPeriodEnd?: string } | null | undefined
): boolean {
  if (!sub?.status) return false;
  return sub.status === 'active' || sub.status === 'grace_period';
}
