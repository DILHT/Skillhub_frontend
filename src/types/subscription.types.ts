// src/types/subscription.types.ts
// Provider listing-gating subscriptions. Field names come straight from the
// live OpenAPI DTOs: SubscriptionPlanConfigDto / SubscriptionDto
// (.openapi-cache.json, verified live 2026-12-18).

export type SubscriptionPlan = 'basic' | 'pro' | 'premium';

// statuses: inactive | active | grace_period | expired (UPPERCASE-free enum)
export type SubscriptionStatus =
  | 'inactive'
  | 'active'
  | 'grace_period'
  | 'expired';

// GET /subscriptions/plans → SubscriptionPlanConfigDto[]
export interface SubscriptionPlanConfigDto {
  id: string;
  plan: SubscriptionPlan;
  name: string;
  description?: string | null;
  monthlyPrice: number;
  currency: string;
  features: PlanFeaturesDto;
  maxServices?: number | null;
  searchPriority: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanFeaturesDto {
  [key: string]: number | boolean | string | string[] | null | undefined;
}

// GET /subscriptions/me | POST /subscriptions/me → SubscriptionDto
export interface SubscriptionDto {
  id: string;
  providerId: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  startedAt: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelledAt?: string | null;
  gracePeriodEndsAt?: string | null;
  amountCharged: number;
  currency: string;
  walletTransactionId?: string | null;
  autoRenew: boolean;
  isFreeTrial: boolean;
  renewalFailedAt?: string | null;
  renewalFailureReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

// POST /subscriptions/me — wallet is charged server-side
export interface SubscribeRequest {
  plan: SubscriptionPlan;
}

// PATCH /subscriptions/me/auto-renew
export interface ToggleAutoRenewRequest {
  autoRenew: boolean;
}
