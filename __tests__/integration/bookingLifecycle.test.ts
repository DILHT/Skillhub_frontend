// __tests__/integration/bookingLifecycle.test.ts
// Full booking lifecycle over the REAL service + interceptor layers with the
// network mocked at the adapter level:
//   create (CLIENT) → accept with quotedPrice → start → complete (PROVIDER)
// plus the server-side transition rules encoded as assertions:
//   accept/decline only from PENDING, start from ACCEPTED, complete from
//   IN_PROGRESS, cancel PENDING|ACCEPTED (reason mandatory), dispute
//   ACCEPTED|IN_PROGRESS; lowercase status enum; list default limit 20;
//   role guards on /bookings/my vs /bookings/provider/incoming.

import { bookingService } from '../../src/service/bookingService';
import { providerService, getProviderActions } from '../../src/service/providerService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest } from '../helpers/axiosMock';
import { mockBookingRow, mockProviderBookingRow } from '../helpers/mockFactories';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

interface LifecycleRow { status: string; row: Record<string, unknown> }

// A tiny fake backend that keeps the state machine — mirrors the backend
// booking controller's transition rules so every 409 is "real".
function makeFakeBookingBackend(): Map<string, LifecycleRow> {
  const bookings = new Map<string, LifecycleRow>();
  const guard: Record<string, string[]> = {
    accept: ['pending'],
    decline: ['pending'],
    start: ['accepted'],
    complete: ['in_progress'],
    cancel: ['pending', 'accepted'],
    dispute: ['accepted', 'in_progress'],
  };

  const next: Record<string, string> = {
    accept: 'accepted',
    decline: 'declined',
    start: 'in_progress',
    complete: 'completed',
    cancel: 'cancelled',
    dispute: 'disputed',
    create: 'pending',
  };

  installAdapter(apiClient, (config) => {
    const req = toRequest(config);
    const url = req.url ?? '';
    const method: string = (config.method ?? 'get').toString();

    if (url === '/bookings/my') {
      const rows = [...bookings.values()].map((b) => b.row);
      return { status: 200, data: { success: true, data: { bookings: rows, total: rows.length } } };
    }
    if (url === '/bookings/provider/incoming') {
      const rows = [...bookings.values()]
        .filter((b) => ['pending', 'accepted', 'in_progress'].includes(b.status))
        .map((b) => b.row);
      return { status: 200, data: { success: true, data: { bookings: rows, total: rows.length } } };
    }
    if (method === 'post' && url === '/bookings') {
      const id = `bk-${bookings.size + 1}`;
      const row: Record<string, unknown> = {
        ...mockBookingRow({ id }),
        status: 'PENDING',
        createdAt: '2026-07-01T00:00:00.000Z',
      };
      bookings.set(id, { status: 'pending', row });
      return { status: 201, data: { success: true, data: row } };
    }

    // /bookings/:id or /bookings/:id/:action
    const parts = url.split('/').filter(Boolean); // ['bookings', ..., ...]
    const bookingId = parts[1] ?? '';
    const action = parts[2] ?? '';
    const entry = bookings.get(bookingId);
    if (!entry) return { status: 404, data: { success: false, message: 'Booking not found' } };

    if (action === '') {
      return { status: 200, data: { success: true, data: entry.row } };
    }
    if (action === 'cancel' && method === 'patch') {
      const reason = (req.body as { reason?: string })?.reason?.trim() ?? '';
      if (!reason) return { status: 400, data: { success: false, message: 'reason should not be empty' } };
    }
    if (!guard[action]?.includes(entry.status)) {
      return {
        status: 409,
        data: { success: false, message: `Cannot ${action} a ${entry.status} booking` },
      };
    }
    const body = (req.body ?? {}) as { quotedPrice?: unknown };
    if (action === 'accept' && body.quotedPrice != null) {
      entry.row.quotedPrice = body.quotedPrice;
    }
    entry.status = next[action];
    entry.row.status = next[action].toUpperCase();
    return { status: 200, data: { success: true, data: entry.row } };
  });

  return bookings;
}

function createBooking(serviceId = 'svc-1') {
  return bookingService.createBooking({
    serviceId,
    scheduledDate: '2026-09-01',
    scheduledTime: '10:00',
    durationHours: 2,
    notes: 'Kitchen tap dripping',
    address: 'Area 49, Lilongwe',
  });
}

test('happy lifecycle: create → accept(quotedPrice) → start → complete', async () => {
  const bookings = makeFakeBookingBackend();

  // 1. client creates
  const created = (await createBooking()) as any;
  expect(created.status).toBe('pending');
  expect(bookings.size).toBe(1);

  // 2. provider accepts with a negotiated quote
  const accepted = (await providerService.acceptBooking(String(created.id), {
    quotedPrice: 31000,
    providerNotes: 'Bringing replacement valve',
  })) as any;
  expect(accepted.status).toBe('accepted');
  expect(accepted.quotedPrice).toBe(31000);

  // 3. provider starts on the day
  const started = (await providerService.startBooking(String(created.id))) as any;
  expect(started.status).toBe('in_progress');

  // 4. and completes
  const completed = (await providerService.completeBooking(String(created.id), {
    providerNotes: 'Job done',
  })) as any;
  expect(completed.status).toBe('completed');
  expect(getProviderActions('completed')).toEqual([]);

  // The client list sees the final state with lowercase enums
  const { bookings: list, total } = await bookingService.getMyBookings();
  expect(total).toBe(1);
  expect((list[0] as any).status).toBe('completed');
});

describe('server-side transition rules (409s surface verbatim)', () => {
  test('complete directly from PENDING is rejected; start from PENDING too', async () => {
    const bookings = makeFakeBookingBackend();
    const created = (await createBooking()) as any;

    await expect(providerService.completeBooking(String(created.id))).rejects.toMatchObject({
      status: 409,
      message: 'Cannot complete a pending booking',
    });
    expect(bookings.get(String(created.id))?.status).toBe('pending');
    await expect(providerService.startBooking(String(created.id))).rejects.toMatchObject({
      status: 409,
      message: 'Cannot start a pending booking',
    });
  });

  test('decline after ACCEPT is rejected', async () => {
    makeFakeBookingBackend();
    const created = (await createBooking()) as any;
    await providerService.acceptBooking(String(created.id));
    await expect(providerService.declineBooking(String(created.id))).rejects.toMatchObject({
      status: 409,
      message: 'Cannot decline a accepted booking',
    });
  });

  test('dispute outside ACCEPTED|IN_PROGRESS is rejected', async () => {
    makeFakeBookingBackend();
    const created = (await createBooking()) as any; // pending
    await expect(bookingService.disputeBooking(String(created.id))).rejects.toMatchObject({
      status: 409,
      message: 'Cannot dispute a pending booking',
    });
  });
});

describe('cancel rules', () => {
  test('cancel from ACCEPTED works with a mandatory reason; empty reason is a 400', async () => {
    makeFakeBookingBackend();
    const created = (await createBooking()) as any;
    await providerService.acceptBooking(String(created.id));

    // client-side guard fires BEFORE any network call
    await expect(bookingService.cancelBooking(String(created.id), '   ')).rejects.toThrow(
      'A cancellation reason is required.'
    );

    const cancelled = (await bookingService.cancelBooking(String(created.id), 'Found another provider')) as any;
    expect(cancelled.status).toBe('cancelled');
  });

  test('cancel from COMPLETED is rejected', async () => {
    makeFakeBookingBackend();
    const created = (await createBooking()) as any;
    await providerService.acceptBooking(String(created.id));
    await providerService.startBooking(String(created.id));
    await providerService.completeBooking(String(created.id));
    await expect(bookingService.cancelBooking(String(created.id), 'too late')).rejects.toMatchObject({
      status: 409,
      message: 'Cannot cancel a completed booking',
    });
  });
});

test('role guards: /bookings/my is CLIENT-only, /bookings/provider/incoming is PROVIDER-only', async () => {
  installAdapter(apiClient, (config) => {
    const req = toRequest(config);
    if (req.url === '/bookings/my') {
      return { status: 403, data: { message: 'Forbidden (needs role client or both)' } };
    }
    return { status: 403, data: { message: 'Forbidden (needs role provider or both)' } };
  });
  await expect(bookingService.getMyBookings()).rejects.toMatchObject({ status: 403 });
  await expect(providerService.getIncomingBookings()).rejects.toMatchObject({ status: 403 });
});

test('list pagination contract: default limit 20 + offset-based paging', async () => {
  const seen: RecordedRequest[] = [];
  installAdapter(apiClient, (config) => {
    seen.push(toRequest(config));
    const params = (config.params ?? {}) as { limit?: number; offset?: number };
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 20; // backend default
    const rows = Array.from({ length: limit }, (_, i) =>
      mockProviderBookingRow({ id: `bk-${offset + i}` })
    );
    return { status: 200, data: { success: true, data: { bookings: rows, total: 45 } } };
  });

  const page1 = await providerService.getIncomingBookings({ limit: 20 });
  expect(seen[0].params).toEqual({ limit: 20 });
  expect(page1.bookings).toHaveLength(20);
  const page2 = await providerService.getIncomingBookings({ limit: 20, offset: 20 });
  expect(seen[1].params).toEqual({ limit: 20, offset: 20 });
  expect(page2.bookings[0].id).toBe('bk-20');
});
