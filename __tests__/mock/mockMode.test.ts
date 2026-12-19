// __tests__/mock/mockMode.test.ts
// EXPO_PUBLIC_USE_MOCK=true — the service layer must serve consistent mock
// data locally (no network, no apiClient calls) with the same shapes as
// real mode. This file sets the env BEFORE the modules load, so IS_MOCK
// constant picks it up.

process.env.EXPO_PUBLIC_USE_MOCK = 'true';

import { bookingService } from '../../src/service/bookingService';
import { walletService } from '../../src/service/walletService';
import { serviceService } from '../../src/service/serviceService';
import { notificationService } from '../../src/service/notificationService';
import { apiClient } from '../../src/service/api';
import { MOCK_SERVICES } from '../../src/mock/mockData';
import { installAdapter } from '../helpers/axiosMock';

const deadAdapter = installAdapter(apiClient, () => ({
  status: 500,
  data: { message: 'MOCK MODE MUST NOT TOUCH THE NETWORK' },
}));

function assertNoNetwork() {
  expect(deadAdapter.mock.calls.length).toBe(0);
}

beforeEach(() => {
  deadAdapter.mockClear();
});

describe('bookingService in mock mode', () => {
  test('getMyBookings returns mock bookings without network access', async () => {
    const res = await bookingService.getMyBookings();
    expect(res.bookings.length).toBeGreaterThan(0);
    expect(res.total).toBe(res.bookings.length);
    assertNoNetwork();
  });

  test('getMyBookings filters by status server-style', async () => {
    const { bookings } = await bookingService.getMyBookings({ status: 'accepted' });
    bookings.forEach((b) => expect(b.status).toBe('accepted'));
    assertNoNetwork();
  });

  test('getBookingById resolves mocks and 404s on unknown ids', async () => {
    const found = await bookingService.getBookingById('bk-1');
    expect(found).toMatchObject({ id: 'bk-1' });
    await expect(bookingService.getBookingById('bk-404')).rejects.toThrow('Booking not found');
    assertNoNetwork();
  });

  test('createBooking returns a pending booking linked to mock services', async () => {
    const created = await bookingService.createBooking({
      serviceId: 'svc-1',
      scheduledDate: '2026-10-01',
      scheduledTime: '09:00',
      durationHours: 2,
      notes: 'mock',
      address: 'Mock address',
    }) as any;
    expect(created.status).toBe('pending');
    expect(created.id).toMatch(/^bk-/);
    expect(created.providerId).toBe(MOCK_SERVICES[0].provider.id);
    assertNoNetwork();
  });

  test('cancel still demands a non-empty reason in mock mode, then flips state', async () => {
    await expect(bookingService.cancelBooking('bk-1', '')).rejects.toThrow(
      'A cancellation reason is required.'
    );
    const cancelled = await bookingService.cancelBooking('bk-1', 'changed plans');
    expect((cancelled as any).status).toBe('cancelled');
    expect((cancelled as any).cancellationReason).toBe('changed plans');
    assertNoNetwork();
  });
});

describe('walletService in mock mode', () => {
  test('balance + transactions come from fixtures in a consistent shape', async () => {
    const balance = await walletService.getBalance();
    expect(balance).toMatchObject({ currency: 'NGN', isFrozen: false });
    expect(typeof balance.balance).toBe('number');

    const txs = await walletService.getTransactions();
    expect(txs.length).toBeGreaterThan(0);
    for (const t of txs) {
      expect(['deposit', 'withdrawal', 'service_payment', 'service_refund', 'platform_fee', 'bonus', 'adjustment']).toContain(t.type);
      expect(['pending', 'completed', 'failed', 'reversed']).toContain(t.status);
      expect(t.balanceBefore).toBe(t.balanceAfter - t.netAmount);
    }
    assertNoNetwork();
  });

  test('a mock top-up is a pending DEPOSIT', async () => {
    const pr = await walletService.topUp(1000, 'airtel');
    expect(pr.type).toBe('deposit');
    expect(pr.status).toBe('pending');
    assertNoNetwork();
  });
});

describe('serviceService in mock mode', () => {
  test('home data + categories + paginated services with no network', async () => {
    const home = await serviceService.getHomeData();
    expect(home.categories.length).toBeGreaterThan(0);
    expect(home.featuredServices.length).toBeGreaterThan(0);

    const page = await serviceService.getServices({ page: 1, limit: 5 });
    expect(page.data).toHaveLength(5);
    expect(page.total).toBeGreaterThan(0);
    assertNoNetwork();
  });

  test('the mock services satisfy the same transform invariants as real data', async () => {
    const page = await serviceService.getServices({});
    for (const s of page.data) {
      expect(s.title).toBeTruthy();
      expect(['hour', 'day', 'fixed', 'negotiable', 'starting_from']).toContain(s.priceUnit);
      expect(Array.isArray(s.images)).toBe(true);
    }
  });
});

describe('notificationService in mock mode', () => {
  test('list + unread count agree on the unread flags', async () => {
    const list = await notificationService.getNotifications();
    const unread = await notificationService.getUnreadCount();
    expect(unread).toBe(list.filter((n) => n.status === 'unread').length);
    assertNoNetwork();
  });

  test('markAsRead / markAllAsRead resolve without effect', async () => {
    await expect(notificationService.markAsRead('n1')).resolves.toBeUndefined();
    await expect(notificationService.markAllAsRead()).resolves.toBeUndefined();
    assertNoNetwork();
  });
});
