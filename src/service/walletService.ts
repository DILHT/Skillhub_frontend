// src/service/walletService.ts
// Wired to real backend wallet endpoints (confirmed built in backend audit)
// IS_MOCK controlled by env — set to false since wallet API exists

import { apiClient } from './api';
import {
  WalletBalance, Transaction, PaymentRequest, PaymentRequestType,
  PaymentRequestStatus, BankDetails, Escrow, EscrowStatus,
} from '../types/wallet.types';

const IS_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === 'true';

function mockDelay(ms = 500): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MOCK_BALANCE: WalletBalance = {
  id: 'wallet-001', userId: 'user-001',
  balance: 45000, escrowBalance: 16000,
  currency: 'NGN', isFrozen: false,
  totalEarned: 0, totalSpent: 65000,
  updatedAt: new Date().toISOString(),
};

const MOCK_TRANSACTIONS: Transaction[] = [
  { id: 't1', walletId: 'wallet-001', type: 'service_payment', status: 'completed', amount: 25000, fee: 0, netAmount: 25000, currency: 'NGN', balanceBefore: 70000, balanceAfter: 45000, description: 'Home deep cleaning — Grace Gondwe', createdAt: '2024-07-10T08:00:00Z' },
  { id: 't2', walletId: 'wallet-001', type: 'deposit', status: 'completed', amount: 100000, fee: 0, netAmount: 100000, currency: 'NGN', balanceBefore: 0, balanceAfter: 100000, description: 'Airtel Money top-up', createdAt: '2024-07-08T10:00:00Z' },
  { id: 't3', walletId: 'wallet-001', type: 'service_refund', status: 'completed', amount: 5000, fee: 0, netAmount: 5000, currency: 'NGN', balanceBefore: 65000, balanceAfter: 70000, description: 'Cancelled tutoring session', createdAt: '2024-07-05T14:00:00Z' },
  { id: 't4', walletId: 'wallet-001', type: 'service_payment', status: 'completed', amount: 15000, fee: 0, netAmount: 15000, currency: 'NGN', balanceBefore: 80000, balanceAfter: 65000, description: 'Plumbing repairs — Chisomo Phiri', createdAt: '2024-07-02T09:00:00Z' },
  { id: 't5', walletId: 'wallet-001', type: 'deposit', status: 'completed', amount: 50000, fee: 0, netAmount: 50000, currency: 'NGN', balanceBefore: 30000, balanceAfter: 80000, description: 'TNM Mpamba top-up', createdAt: '2024-06-28T11:00:00Z' },
];

export const walletService = {

  // GET /wallets/me — auto-creates wallet if none exists
  getBalance: async (): Promise<WalletBalance> => {
    if (IS_MOCK) {
      await mockDelay();
      return MOCK_BALANCE;
    }
    const response = await apiClient.get('/wallets/me');
    const data = response.data as any;
    // Map backend WalletDto fields to our WalletBalance type
    return {
      id: data.id,
      userId: data.userId,
      balance: data.balance ?? 0,
      escrowBalance: data.escrowBalance ?? 0,
      currency: data.currency ?? 'NGN',
      isFrozen: data.isFrozen ?? false,
      totalEarned: data.totalEarned ?? 0,
      totalSpent: data.totalSpent ?? 0,
      updatedAt: data.updatedAt,
    };
  },

  // GET /wallets/me/transactions — paginated (default limit 20 server-side),
  // optional ?type=&status= filters (backend enums are UPPERCASE-insensitive
  // per the controller's normalization; lowercase values are accepted).
  getTransactionsPaged: async (params?: {
    type?: string;
    status?: string;
    createdAfter?: string;
    createdBefore?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: Transaction[]; total: number }> => {
    if (IS_MOCK) {
      await mockDelay(400);
      return { items: MOCK_TRANSACTIONS, total: MOCK_TRANSACTIONS.length };
    }
    const query: Record<string, unknown> = { limit: params?.limit ?? 50 };
    if (params?.type) query.type = params.type;
    if (params?.status) query.status = params.status;
    if (params?.createdAfter) query.createdAfter = params.createdAfter;
    if (params?.createdBefore) query.createdBefore = params.createdBefore;
    if (params?.offset !== undefined) query.offset = params.offset;
    const response = await apiClient.get('/wallets/me/transactions', { params: query });
    const data = response.data as any;
    const rawList = data?.items ?? data?.transactions ?? data ?? [];
    const rawItems = Array.isArray(rawList) ? rawList : [];
    return {
      // PaginatedTransactionsDto: { items, total, limit, offset }
      total: data?.total ?? rawItems.length,
      items: rawItems.map((t: any) => ({
        ...t,
        // Normalize UPPERCASE backend type to lowercase for the UI
        type: (t.type ?? '').toLowerCase(),
        status: (t.status ?? '').toLowerCase(),
        fee: t.fee ?? 0,
        netAmount: t.netAmount ?? t.amount ?? 0,
        balanceBefore: t.balanceBefore ?? 0,
        balanceAfter: t.balanceAfter ?? 0,
      })),
    };
  },

  // Backward-compatible, non-paged alias for the wallet screens (they map the
  // whole array). Same normalization as getTransactionsPaged.
  getTransactions: async (): Promise<Transaction[]> => {
    if (IS_MOCK) {
      await mockDelay(400);
      return MOCK_TRANSACTIONS;
    }
    const { items } = await walletService.getTransactionsPaged({ limit: 50 });
    return items;
  },

  // GET /wallets/me/transactions/:id
  getTransaction: async (id: string): Promise<Transaction> => {
    const response = await apiClient.get(`/wallets/me/transactions/${id}`);
    const t = response.data as any;
    return {
      ...t,
      type: (t.type ?? '').toLowerCase(),
      status: (t.status ?? '').toLowerCase(),
      fee: t.fee ?? 0,
      netAmount: t.netAmount ?? t.amount ?? 0,
      balanceBefore: t.balanceBefore ?? 0,
      balanceAfter: t.balanceAfter ?? 0,
    };
  },

  // POST /wallets/me/deposit
  // IMPORTANT: the backend only CREATES a PaymentRequest (status PENDING) —
  // money is credited only when an ADMIN approves it. The returned
  // PaymentRequest must always be shown to the user in its pending state;
  // this function deliberately never claims success on the wallet itself.
  topUp: async (
    amount: number,
    method: string
  ): Promise<PaymentRequest> => {
    if (IS_MOCK) {
      await mockDelay(1000);
      const now = new Date().toISOString();
      return {
        id: `pr-${Date.now()}`, userId: 'user-001', walletId: 'wallet-001',
        type: 'deposit', amount, fee: 0, currency: 'NGN',
        status: 'pending', gateway: 'paychangu',
        notes: `Top-up via ${method}`, createdAt: now, updatedAt: now,
      };
    }
    const response = await apiClient.post('/wallets/me/deposit', {
      amount,
      currency: 'NGN',
      gateway: methodToGateway(method),
      notes: `Top-up via ${method}`,
    });
    return transformPaymentRequest(response.data);
  },

  // POST /wallets/me/withdrawal — same as deposits: creates a PENDING
  // request processed by an admin. bankDetails is a free-form record per the
  // backend's InitiateWithdrawalRequest.
  requestWithdrawal: async (data: {
    amount: number;
    method: string;
    bankDetails?: BankDetails;
    notes?: string;
  }): Promise<PaymentRequest> => {
    if (IS_MOCK) {
      await mockDelay(1000);
      const now = new Date().toISOString();
      return {
        id: `pr-${Date.now()}`, userId: 'user-001', walletId: 'wallet-001',
        type: 'withdrawal', amount: data.amount, fee: 0, currency: 'NGN',
        status: 'pending', gateway: methodToGateway(data.method),
        notes: data.notes ?? `Withdrawal via ${data.method}`,
        createdAt: now, updatedAt: now,
      };
    }
    const response = await apiClient.post('/wallets/me/withdrawal', {
      amount: data.amount,
      currency: 'NGN',
      gateway: methodToGateway(data.method),
      ...(data.bankDetails && Object.keys(data.bankDetails).length > 0
        ? { bankDetails: data.bankDetails }
        : {}),
      ...(data.notes ? { notes: data.notes } : {}),
    });
    return transformPaymentRequest(response.data);
  },

  // GET /wallets/me/payment-requests — deposits + withdrawals with their
  // real statuses (pending | processing | completed | failed | cancelled).
  getPaymentRequests: async (params?: {
    type?: string;
    status?: string;
    gateway?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ requests: PaymentRequest[]; total: number }> => {
    if (IS_MOCK) {
      await mockDelay(300);
      return { requests: [], total: 0 };
    }
    const response = await apiClient.get('/wallets/me/payment-requests', {
      params: {
        limit: params?.limit ?? 20,
        ...(params?.offset !== undefined ? { offset: params.offset } : {}),
        ...(params?.type ? { type: params.type } : {}),
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.gateway ? { gateway: params.gateway } : {}),
      },
    });
    const data = response.data as any;
    const rawList = data?.items ?? data?.requests ?? data ?? [];
    return {
      requests: Array.isArray(rawList) ? rawList.map(transformPaymentRequest) : [],
      total: data?.total ?? (Array.isArray(rawList) ? rawList.length : 0),
    };
  },

  // GET /wallets/me/payment-requests/:id — detail view for a single request
  getPaymentRequest: async (id: string): Promise<PaymentRequest> => {
    const response = await apiClient.get(`/wallets/me/payment-requests/${id}`);
    return transformPaymentRequest(response.data);
  },

  // PATCH /wallets/me/payment-requests/:id/cancel — only pending ones
  // (backend enforces; everything else 4xxs with the real reason).
  cancelPaymentRequest: async (id: string): Promise<PaymentRequest> => {
    const response = await apiClient.patch(
      `/wallets/me/payment-requests/${id}/cancel`
    );
    return transformPaymentRequest(response.data);
  },

  // GET /wallets/escrow/booking/:bookingId — escrow account for one booking
  // (participant-only). Lets the booking detail screens show real escrow
  // state instead of trusting booking.paymentStatus alone.
  getEscrowForBooking: async (bookingId: string): Promise<Escrow | null> => {
    try {
      const response = await apiClient.get(`/wallets/escrow/booking/${bookingId}`);
      const data = response.data as any;
      if (!data?.id) return null;
      return {
        ...data,
        status: (String(data.status ?? 'holding')).toLowerCase() as EscrowStatus,
      };
    } catch (e: any) {
      // No escrow created yet for this booking (pre-payment) — a 404 is a
      // normal state, not an error.
      if (e?.status === 404) return null;
      throw e;
    }
  },
};

// UI payment methods → backend PaymentGateway enum values. Mobile money goes
// through Paychangu; bank transfers are processed manually by admins.
function methodToGateway(method: string): string {
  switch (method) {
    case 'bank': return 'manual';
    case 'tnm': return 'paychangu';   // TNM Mpamba
    case 'airtel': return 'paychangu';
    default: return 'paychangu';
  }
}

function transformPaymentRequest(raw: any): PaymentRequest {
  return {
    ...raw,
    type: (String(raw?.type ?? 'deposit').toLowerCase()) as PaymentRequestType,
    status: (String(raw?.status ?? 'pending').toLowerCase()) as PaymentRequestStatus,
    fee: raw?.fee ?? 0,
    gateway: String(raw?.gateway ?? '').toLowerCase(),
  };
}