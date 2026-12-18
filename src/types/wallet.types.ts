// src/types/wallet.types.ts

export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'service_payment'
  | 'service_refund'
  | 'platform_fee'
  | 'bonus'
  | 'adjustment';

export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'reversed';

export interface WalletBalance {
  id: string;
  userId: string;
  balance: number;
  escrowBalance: number;
  currency: string;
  isFrozen: boolean;
  totalEarned: number;
  totalSpent: number;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  walletId: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  fee: number;
  netAmount: number;
  currency: string;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  bookingId?: string;
  gateway?: string;
  gatewayTransactionId?: string;
  createdAt: string;
}

// A deposit/withdrawal REQUEST — the backend's PaymentRequestDto. Money is NOT
// credited/debited at creation: deposits and withdrawals stay PENDING until an
// admin processes them (backend wallets controller). The UI must always show
// this state or it lies to the user about money.
export type PaymentRequestType = 'deposit' | 'withdrawal';
export type PaymentRequestStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface PaymentRequest {
  id: string;
  userId: string;
  walletId: string;
  type: PaymentRequestType;
  amount: number;
  fee: number;
  currency: string;
  status: PaymentRequestStatus;
  gateway: string;
  gatewayRef?: string | null;
  notes?: string | null;
  processedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// InitiateWithdrawalRequest.bankDetails is a free Record<string, unknown> —
// these are the keys the withdrawal screen collects for a bank payout.
export interface BankDetails {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  mobileNumber?: string;
}

// EscrowDto — GET /wallets/escrow/booking/:bookingId (participant only).
// status: holding | released | refunded | disputed.
export type EscrowStatus = 'holding' | 'released' | 'refunded' | 'disputed';

export interface Escrow {
  id: string;
  bookingId: string;
  clientId: string;
  providerId: string;
  amount: number;
  platformFee: number;
  providerPayout: number;
  currency: string;
  status: EscrowStatus;
  heldAt: string;
  releasedAt?: string | null;
  refundedAt?: string | null;
  debitTransactionId?: string | null;
  releaseTransactionId?: string | null;
  createdAt: string;
  updatedAt: string;
}