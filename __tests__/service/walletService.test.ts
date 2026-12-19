// __tests__/service/walletService.test.ts
// Wallet flow checks (real HTTP mocked at the adapter level):
//   - WalletBalance mapping with defensive defaults
//   - transactions list normalization (UPPERCASE → lowercase)
//   - deposits/withdrawals only CREATE a pending PaymentRequest (never claim success)
//   - gateway mapping (bank → manual, mobile money → paychangu)
//   - withdrawal bankDetails omitted when empty

import { walletService } from '../../src/service/walletService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest, MockReply } from '../helpers/axiosMock';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

let adapter!: jest.Mock;
let route!: (req: RecordedRequest) => MockReply;

beforeEach(() => {
  route = () => ({ status: 200, data: { success: true, data: {} } });
  adapter = installAdapter(apiClient, (config) => route(toRequest(config)));
});

afterEach(() => {
  route = () => ({ status: 200, data: { success: true, data: {} } });
  jest.restoreAllMocks();
});

describe('getBalance', () => {
  test('GET /wallets/me maps the WalletDto with defensive defaults', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/wallets/me`);
      return {
        status: 200,
        data: {
          success: true,
          data: {
            id: 'w-1',
            userId: 'u-1',
            balance: 45000,
            escrowBalance: 16000,
            currency: 'NGN',
            isFrozen: false,
            totalEarned: 0,
            totalSpent: 65000,
            updatedAt: '2026-07-01T00:00:00.000Z',
          },
        },
      };
    };
    const w = await walletService.getBalance();
    expect(w).toMatchObject({ id: 'w-1', balance: 45000, escrowBalance: 16000, isFrozen: false });
  });

  test('missing numeric fields fall back to zero / false — never NaN/undefined', async () => {
    route = (req) => ({
      status: 200,
      data: { success: true, data: { id: 'w-1', userId: 'u-1' } },
    });
    const w = await walletService.getBalance();
    expect(w.balance).toBe(0);
    expect(w.escrowBalance).toBe(0);
    expect(w.totalEarned).toBe(0);
    expect(w.totalSpent).toBe(0);
    expect(w.isFrozen).toBe(false);
    expect(w.currency).toBe('NGN');
  });
});

describe('getTransactions', () => {
  test('GETs with limit 50 and normalizes UPPERCASE type/status to lowercase', async () => {
    route = (req) => {
      expect(req.params).toEqual({ limit: 50 });
      return {
        status: 200,
        data: {
          success: true,
          data: {
            items: [
              { id: 't1', type: 'DEPOSIT', status: 'COMPLETED', amount: 100000, currency: 'NGN', description: 'Top-up' },
              { id: 't2', type: 'SERVICE_PAYMENT', status: 'COMPLETED', amount: 25000, fee: 500, netAmount: 24500 },
            ],
          },
        },
      };
    };
    const txs = await walletService.getTransactions();
    expect(txs[0]).toMatchObject({ type: 'deposit', status: 'completed' });
    expect(txs[1]).toMatchObject({ type: 'service_payment', fee: 500, netAmount: 24500 });
    // missing balanceBefore/After default to 0
    expect(txs[0].balanceBefore).toBe(0);
    expect(txs[0].balanceAfter).toBe(0);
  });

  test('falls back to .transactions, then to a bare array payload', async () => {
    route = () => ({
      status: 200,
      data: {
        success: true,
        data: [{ id: 't9', type: 'BONUS', status: 'PENDING', amount: 100 }],
      },
    });
    const txs = await walletService.getTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ type: 'bonus', status: 'pending', netAmount: 100 });
  });
});

describe('topUp (deposit request)', () => {
  test('POST /wallets/me/deposit returns a PENDING PaymentRequest', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/wallets/me/deposit`);
      return {
        status: 200,
        data: {
          success: true,
          data: {
            id: 'pr-1',
            type: 'DEPOSIT',
            amount: 50000,
            status: 'PENDING',
            gateway: 'PAYCHANGU',
            fee: 0,
          },
        },
      };
    };
    const pr = await walletService.topUp(50000, 'airtel');
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.body).toEqual({
      amount: 50000,
      currency: 'NGN',
      gateway: 'paychangu',
      notes: 'Top-up via airtel',
    });
    // normalized to lowercase for the UI, status pending — money NOT credited yet
    expect(pr.type).toBe('deposit');
    expect(pr.status).toBe('pending');
  });

  test('bank method maps to the manual gateway', async () => {
    await walletService.topUp(1000, 'bank');
    expect((adapter.mock.calls.map((c) => toRequest(c[0]))[0].body as any).gateway).toBe('manual');
  });

  test('unknown method defaults to paychangu', async () => {
    await walletService.topUp(1000, 'mystery-wallet');
    expect((adapter.mock.calls.map((c) => toRequest(c[0]))[0].body as any).gateway).toBe('paychangu');
  });
});

describe('requestWithdrawal', () => {
  test('POST /wallets/me/withdrawal includes bankDetails only when populated', async () => {
    route = () => ({
      status: 200,
      data: {
        success: true,
        data: { id: 'pr-2', type: 'WITHDRAWAL', status: 'PENDING', amount: 20000 },
      },
    });
    const pr = await walletService.requestWithdrawal({
      amount: 20000,
      method: 'bank',
      bankDetails: { bankName: 'Nedbank', accountNumber: '123' },
      notes: 'Monthly payout',
    });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/wallets/me/withdrawal`);
    expect(req.body).toMatchObject({
      amount: 20000,
      currency: 'NGN',
      gateway: 'manual',
      bankDetails: { bankName: 'Nedbank', accountNumber: '123' },
      notes: 'Monthly payout',
    });
    expect(pr.type).toBe('withdrawal');
    expect(pr.status).toBe('pending');
  });

  test('empty bankDetails object is omitted from the payload', async () => {
    await walletService.requestWithdrawal({ amount: 1000, method: 'tnm', bankDetails: {} });
    const body = adapter.mock.calls.map((c) => toRequest(c[0]))[0].body as any;
    expect(body.bankDetails).toBeUndefined();
    expect(body.gateway).toBe('paychangu');
  });
});

describe('getPaymentRequests / cancelPaymentRequest', () => {
  test('GETs payment requests with default limit 20 and paginated envelope', async () => {
    route = (req) => ({
      status: 200,
      data: {
        success: true,
        data: {
          requests: [{ id: 'pr-1', type: 'DEPOSIT', status: 'PENDING', amount: 5 }],
          total: 1,
        },
      },
    });
    const { requests, total } = await walletService.getPaymentRequests();
    expect(total).toBe(1);
    expect(requests[0].status).toBe('pending');
    // explicit offset pagination
    await walletService.getPaymentRequests({ limit: 10, offset: 10 });
    const reqs = adapter.mock.calls.map((c) => toRequest(c[0]));
    expect(reqs[0].params).toEqual({ limit: 20 });
    expect(reqs[1].params).toEqual({ limit: 10, offset: 10 });
  });

  test('cancel only targets pending requests — PATCHes .../:id/cancel', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/wallets/me/payment-requests/pr-9/cancel`);
      expect(req.method).toBe('patch');
      return {
        status: 200,
        data: { success: true, data: { id: 'pr-9', type: 'deposit', status: 'CANCELLED' } },
      };
    };
    const pr = await walletService.cancelPaymentRequest('pr-9');
    expect(pr.status).toBe('cancelled');
  });

  test('a non-pending cancel surfaces the backend reason', async () => {
    route = () => ({ status: 400, data: { message: 'Only pending payment requests can be cancelled' } });
    await expect(walletService.cancelPaymentRequest('pr-9')).rejects.toMatchObject({
      message: 'Only pending payment requests can be cancelled',
      status: 400,
    });
  });
});
