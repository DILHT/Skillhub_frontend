// __tests__/integration/walletFlow.test.ts
// Wallet round trip over the real service layer:
//   get balance → deposit request (pending) → withdrawal request →
//   payment requests list → cancel pending → transactions ledger

import { walletService } from '../../src/service/walletService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest } from '../helpers/axiosMock';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

let requestLog: RecordedRequest[] = [];

beforeEach(() => {
  requestLog = [];
});

function installWalletBackend(wallet: Record<string, unknown>) {
  const paymentRequests: Record<string, unknown>[] = [];

  installAdapter(apiClient, (config) => {
    const req = toRequest(config);
    requestLog.push(req);
    const url = req.url ?? '';
    const method = req.method;

    if (method === 'get' && url === '/wallets/me') {
      return { status: 200, data: { success: true, data: wallet } };
    }
    if (method === 'get' && url === '/wallets/me/transactions') {
      return {
        status: 200,
        data: {
          success: true,
          data: {
            items: [
              { id: 't-2', type: 'DEPOSIT', status: 'COMPLETED', amount: 100000, fee: 0, netAmount: 100000, description: 'Airtel top-up' },
              { id: 't-1', type: 'SERVICE_PAYMENT', status: 'COMPLETED', amount: 25000, fee: 1250, netAmount: 23750 },
            ],
          },
        },
      };
    }
    if (method === 'post' && url === '/wallets/me/deposit') {
      const body = req.body as any;
      if (!body.amount || body.amount <= 0) {
        return { status: 400, data: { success: false, message: 'amount must be a positive number' } };
      }
      const pr = {
        id: `pr-${paymentRequests.length + 1}`,
        userId: wallet.userId,
        walletId: wallet.id,
        type: 'DEPOSIT',
        amount: body.amount,
        fee: 0,
        currency: 'NGN',
        status: 'PENDING',
        gateway: body.gateway,
        notes: body.notes,
        createdAt: '2026-07-01T00:00:00.000Z',
        updatedAt: '2026-07-01T00:00:00.000Z',
      };
      paymentRequests.push(pr);
      return { status: 201, data: { success: true, data: pr } };
    }
    if (method === 'post' && url === '/wallets/me/withdrawal') {
      const body = req.body as any;
      if (body.amount > wallet.balance) {
        return { status: 400, data: { success: false, message: 'Insufficient wallet balance' } };
      }
      const pr = {
        id: `pr-${paymentRequests.length + 1}`,
        type: 'WITHDRAWAL',
        amount: body.amount,
        status: 'PENDING',
        gateway: body.gateway,
        bankDetails: body.bankDetails ?? null,
      };
      paymentRequests.push(pr);
      return { status: 201, data: { success: true, data: pr } };
    }
    if (method === 'get' && url === '/wallets/me/payment-requests') {
      return {
        status: 200,
        data: { success: true, data: { requests: paymentRequests, total: paymentRequests.length } },
      };
    }
    if (method === 'patch' && url.includes('/payment-requests/') && url.endsWith('/cancel')) {
      const id = url.split('/')[3];
      const pr: any = paymentRequests.find((p: any) => p.id === id);
      if (!pr) return { status: 404, data: { success: false, message: 'Payment request not found' } };
      if (pr.status !== 'PENDING') {
        return { status: 400, data: { success: false, message: 'Only pending payment requests can be cancelled' } };
      }
      pr.status = 'CANCELLED';
      return { status: 200, data: { success: true, data: pr } };
    }
    return { status: 500, data: { success: false, message: `unexpected ${method} ${url}` } };
  });

  return paymentRequests;
}

const WALLET = {
  id: 'w-1',
  userId: 'u-1',
  balance: 45000,
  escrowBalance: 16000,
  currency: 'NGN',
  isFrozen: false,
  totalEarned: 0,
  totalSpent: 65000,
  updatedAt: '2026-07-01T00:00:00.000Z',
};

test('wallet flow: balance → deposit → withdrawal → payment-requests → cancel → ledger', async () => {
  const paymentRequests = installWalletBackend(WALLET);

  // 1. balance read
  const balance = await walletService.getBalance();
  expect(balance.balance).toBe(45000);
  expect(balance.escrowBalance).toBe(16000);

  // 2. deposit request — creates a PENDING request, money is NOT credited yet
  const deposit = await walletService.topUp(50000, 'airtel');
  expect(deposit.status).toBe('pending');
  expect(deposit.type).toBe('deposit');
  expect(paymentRequests).toHaveLength(1);
  // balance read again still shows the uncredited balance (deposit is pending)
  const stillPending = await walletService.getBalance();
  expect(stillPending.balance).toBe(45000);

  // 3. withdrawal request with bank details
  const withdrawal = await walletService.requestWithdrawal({
    amount: 10000,
    method: 'tnm',
    bankDetails: { mobileNumber: '+265991234567' },
  });
  expect(withdrawal.type).toBe('withdrawal');
  expect(withdrawal.status).toBe('pending');
  expect(paymentRequests).toHaveLength(2);

  // 4. payment-requests list echoes both with their server-side statuses
  const { requests, total } = await walletService.getPaymentRequests();
  expect(total).toBe(2);
  const normalizedTypes = requests.map((r) => r.type);
  expect(normalizedTypes).toEqual(['deposit', 'withdrawal']);

  // 5. cancel the pending deposit
  const cancelled = await walletService.cancelPaymentRequest('pr-1');
  expect(cancelled.status).toBe('cancelled');
  // cancelling twice → 400 with the real backend reason
  await expect(walletService.cancelPaymentRequest('pr-1')).rejects.toMatchObject({
    status: 400,
    message: 'Only pending payment requests can be cancelled',
  });

  // 6. transactions ledger — normalized for the UI
  const txs = await walletService.getTransactions();
  expect(txs).toHaveLength(2);
  expect(txs[0]).toMatchObject({ type: 'deposit', status: 'completed', netAmount: 100000 });
  expect(txs[1]).toMatchObject({ type: 'service_payment', fee: 1250, netAmount: 23750 });

  // Every endpoint stayed under /wallets/me — no stray hosts
  const hosts = new Set(requestLog.map((r) => r.fullUrl!.replace(/^https:\/\//, '').split('/')[0]));
  expect(requestLog.length).toBeGreaterThan(6);
  expect([...hosts]).toEqual(['skillhub-backend-3pqd.onrender.com']);
  expect(requestLog.every((r) => r.fullUrl!.includes('/api/v1/wallets/me'))).toBe(true);
});

test('overdrawn withdrawal is rejected with the backend message', async () => {
  installWalletBackend({ ...WALLET, balance: 1000 });
  await expect(
    walletService.requestWithdrawal({ amount: 5000, method: 'bank', bankDetails: { bankName: 'Nedbank' } })
  ).rejects.toMatchObject({
    status: 400,
    message: 'Insufficient wallet balance',
  });
});

test('deposit/withdrawal bodies always carry the NGN currency + mapped gateway', async () => {
  installWalletBackend(WALLET);
  await walletService.topUp(1000, 'bank');
  expect((requestLog[0].body as any)).toMatchObject({
    amount: 1000,
    currency: 'NGN',
    gateway: 'manual',
    notes: 'Top-up via bank',
  });
  await walletService.requestWithdrawal({ amount: 500, method: 'airtel' });
  expect((requestLog[1].body as any)).toMatchObject({ gateway: 'paychangu', currency: 'NGN' });
});
