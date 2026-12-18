// src/service/subscriptionService.ts
// Provider subscription endpoints (listing-gating: plan → search priority /
// max services). Contract from the live OpenAPI spec, probed 2026-12-18:
//   GET    /subscriptions/plans        → SubscriptionPlanConfigDto[]  (⚠ 401 without JWT on prod)
//   GET    /subscriptions/plans/:plan  → SubscriptionPlanConfigDto
//   GET    /subscriptions/me          → SubscriptionDto | { subscription: … | null } (object shape)
//   POST   /subscriptions/me          { plan } → SubscriptionDto (charges the wallet)
//   DELETE /subscriptions/me          → SubscriptionDto (active until period end)
//   PATCH  /subscriptions/me/auto-renew { autoRenew } → SubscriptionDto

import { apiClient } from './api';
import {
  SubscriptionPlan,
  SubscriptionPlanConfigDto,
  SubscriptionDto,
  SubscribeRequest,
} from '../types/subscription.types';

export type { SubscribeRequest };

// GET /subscriptions/me is spec'd as a bare object; the concrete member key
// has not been pinned live (401 unauthenticated). Accept both the wrapped and
// bare SubscriptionDto shapes and resolve to null when none exists.
function normalizeMySubscription(raw: any): SubscriptionDto | null {
  if (!raw) return null;
  const candidate = raw.subscription ?? raw;
  if (candidate?.id) return candidate as SubscriptionDto;
  // { hasSubscription: false, message } style responses
  return null;
}

export const subscriptionService = {
  // GET /subscriptions/plans
  getPlans: async (): Promise<SubscriptionPlanConfigDto[]> => {
    const response = await apiClient.get('/subscriptions/plans');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.plans ?? []);
  },

  // GET /subscriptions/plans/:plan
  getPlan: async (plan: SubscriptionPlan): Promise<SubscriptionPlanConfigDto> => {
    const response = await apiClient.get(`/subscriptions/plans/${plan}`);
    return response.data as SubscriptionPlanConfigDto;
  },

  // GET /subscriptions/me — null when the provider has never subscribed
  getMySubscription: async (): Promise<SubscriptionDto | null> => {
    const response = await apiClient.get('/subscriptions/me');
    const data = response.data as any;
    return normalizeMySubscription(data?.data ?? data);
  },

  // POST /subscriptions/me — backend charges the wallet and deactivates any
  // current plan. Throws 402/400 with the real message when the balance is
  // short, so callers should surface err.message directly.
  subscribe: async (plan: SubscribeRequest): Promise<SubscriptionDto> => {
    const response = await apiClient.post('/subscriptions/me', plan);
    return response.data as SubscriptionDto;
  },

  // DELETE /subscriptions/me — stays active until the period ends
  cancelSubscription: async (): Promise<SubscriptionDto> => {
    const response = await apiClient.delete('/subscriptions/me');
    return response.data as SubscriptionDto;
  },

  // PATCH /subscriptions/me/auto-renew
  toggleAutoRenew: async (autoRenew: boolean): Promise<SubscriptionDto> => {
    const response = await apiClient.patch('/subscriptions/me/auto-renew', {
      autoRenew,
    });
    return response.data as SubscriptionDto;
  },
};
