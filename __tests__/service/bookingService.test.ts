// __tests__/service/bookingService.test.ts
// Real-mode coverage of bookingService:
//   - transformBooking: scheduledAt split, status/paymentStatus normalization,
//     quote amount + notes mapping, synthesized service/provider/client stubs
//   - createBooking payload shape (scheduledAt ISO build, clientNotes, isRemote)
//   - cancel requires a non-empty reason (backend CancelBookingRequest)
//   - list queries always pass pagination (backend default limit 20)
//   - roles guard: /bookings/my is CLIENT/BOTH only → 403 passthrough

import { bookingService } from '../../src/service/bookingService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest, MockReply } from '../helpers/axiosMock';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

let adapter!: jest.Mock;
let route!: (req: RecordedRequest) => MockReply;

beforeEach(() => {
  route = () => okPaged();
  adapter = installAdapter(apiClient, (config) => route(toRequest(config)));
});

afterEach(() => {
  route = () => okPaged();
  jest.restoreAllMocks();
});

function okPaged(overrides: Record<string, unknown> = {}): MockReply {
  return {
    status: 200,
    data: {
      success: true,
      data: {
        bookings: [],
        total: 0,
        ...overrides,
      },
    },
  };
}

function bookingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'bk-9',
    serviceId: 'svc-1',
    clientId: 'cl-1',
    providerId: 'pv-1',
    title: 'Plumbing hero',
    status: 'PENDING',
    paymentStatus: 'UNPAID',
    scheduledAt: '2026-07-20T09:30:00.000Z',
    quotedPrice: 25000,
    currency: 'NGN',
    clientNotes: 'Bring a ladder',
    isRemote: false,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('getMyBookings', () => {
  test('GET /bookings/my with a default limit of 20 (backend page size)', async () => {
    route = (req) => okPaged({ bookings: [bookingRow()], total: 1 });
    const { bookings, total } = await bookingService.getMyBookings();
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/bookings/my`);
    expect(req.params).toEqual({ limit: 20 });
    expect(total).toBe(1);
    expect(bookings).toHaveLength(1);
  });

  test('passes explicit status/offset filters through as query params', async () => {
    await bookingService.getMyBookings({ status: 'pending', limit: 40, offset: 60 });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.params).toEqual({ limit: 40, status: 'pending', offset: 60 });
  });

  test('transforms backend BookingDto rows for the screens', async () => {
    route = (req) => okPaged({ bookings: [bookingRow()], total: 1 });
    const { bookings } = await bookingService.getMyBookings();
    const b = bookings[0] as any;
    // scheduledAt split into date + HH:mm time
    expect(b.scheduledDate).toBe('2026-07-20');
    expect(b.scheduledTime).toBe('09:30');
    // status enum is lowercase on the wire
    expect(b.status).toBe('pending');
    expect(b.paymentStatus).toBe('unpaid');
    // amount comes from quotedPrice, note field remapped
    expect(b.totalAmount).toBe(25000);
    expect(b.notes).toBe('Bring a ladder');
    // service/provider/client stubs synthesized from bare IDs
    expect(b.service.id).toBe('svc-1');
    expect(b.service.title).toBe('Plumbing hero');
    expect(b.provider.id).toBe('pv-1');
    expect(b.client.id).toBe('cl-1');
  });

  test('normalizes legacy "rejected" onto canonical "declined"', async () => {
    route = (req) =>
      okPaged({ bookings: [bookingRow({ status: 'REJECTED' })], total: 1 });
    const { bookings } = await bookingService.getMyBookings();
    expect((bookings[0] as any).status).toBe('declined');
  });

  test('collapses legacy payment statuses (pending→unpaid, held/released→paid)', async () => {
    route = (req) =>
      okPaged({
        bookings: [
          bookingRow({ id: 'a', paymentStatus: 'HELD' }),
          bookingRow({ id: 'b', paymentStatus: 'pending' }),
        ],
        total: 2,
      });
    const { bookings } = await bookingService.getMyBookings();
    expect((bookings[0] as any).paymentStatus).toBe('paid');
    expect((bookings[1] as any).paymentStatus).toBe('unpaid');
  });

  test('falls back to escrowAmount when quotedPrice is missing', async () => {
    route = (req) =>
      okPaged({ bookings: [bookingRow({ quotedPrice: null, escrowAmount: 12000 })], total: 1 });
    const { bookings } = await bookingService.getMyBookings();
    expect((bookings[0] as any).totalAmount).toBe(12000);
  });

  test('handles a bare-array response (no { bookings, total } wrapper)', async () => {
    adapter = installAdapter(apiClient, () => ({
      status: 200,
      data: { success: true, data: [bookingRow()] },
    }));
    const { bookings, total } = await bookingService.getMyBookings();
    expect(bookings).toHaveLength(1);
    expect(total).toBe(1);
    expect((bookings[0] as any).id).toBe('bk-9');
  });

  test('a 403 for provider-only accounts surfaces the role guard error', async () => {
    route = () => ({ status: 403, data: { message: 'Forbidden' } });
    await expect(bookingService.getMyBookings()).rejects.toMatchObject({
      status: 403,
      message: 'Forbidden',
    });
  });
});

describe('getBookingById', () => {
  test('GET /bookings/:id and transform the row', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/bookings/bk-9`);
      return {
        status: 200,
        data: { success: true, data: bookingRow({ status: 'in_progress' }) },
      };
    };
    const b = (await bookingService.getBookingById('bk-9')) as any;
    expect(b.status).toBe('in_progress');
    expect(b.scheduledTime).toBe('09:30');
  });
});

describe('createBooking', () => {
  test('combines date + time into scheduledAt and maps notes → clientNotes', async () => {
    route = (req) => ({
      status: 200,
      data: { success: true, data: bookingRow({ id: 'bk-new', title: '' }) },
    });
    await bookingService.createBooking({
      serviceId: 'svc-1',
      scheduledDate: '2026-07-20',
      scheduledTime: '14:30',
      durationHours: 2,
      notes: 'Please be on time',
      address: 'Area 47, Lilongwe',
    });
    const req: RecordedRequest = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.method).toBe('post');
    expect(req.fullUrl).toBe(`${BASE}/bookings`);
    expect(req.body).toEqual({
      serviceId: 'svc-1',
      scheduledAt: '2026-07-20T14:30:00.000Z',
      clientNotes: 'Please be on time',
      address: 'Area 47, Lilongwe',
      isRemote: false,
    });
  });

  test('marks the booking isRemote when the client gave no address', async () => {
    await bookingService.createBooking({
      serviceId: 'svc-1',
      scheduledDate: '2026-08-01',
      scheduledTime: '09:00',
      durationHours: 1,
      notes: '',
      address: '   ',
    });
    expect((adapter.mock.calls.map((c) => toRequest(c[0]))[0].body as any).isRemote).toBe(true);
    expect((adapter.mock.calls.map((c) => toRequest(c[0]))[0].body as any).address).toBeUndefined();
  });
});

describe('cancelBooking — reason is mandatory', () => {
  test('rejects an empty reason WITHOUT any network call', async () => {
    await expect(bookingService.cancelBooking('bk-1', '   ')).rejects.toThrow(
      'A cancellation reason is required.'
    );
    expect(adapter.mock.calls.length).toBe(0);
    expect(route).toBeDefined();
  });

  test('trims the reason and PATCHes { reason } to /bookings/:id/cancel', async () => {
    await bookingService.cancelBooking('bk-1', '  Found someone closer  ');
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.method).toBe('patch');
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/cancel`);
    expect(req.body).toEqual({ reason: 'Found someone closer' });
  });

  test('a 409 from an invalid transition keeps the server message', async () => {
    route = () => ({ status: 409, data: { message: 'Only pending or accepted bookings can be cancelled' } });
    await expect(bookingService.cancelBooking('bk-1', 'reason')).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('disputeBooking', () => {
  test('PATCH /bookings/:id/dispute with no body', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/dispute`);
      return { status: 200, data: { success: true, data: bookingRow({ status: 'disputed' }) } };
    };
    const b = (await bookingService.disputeBooking('bk-1')) as any;
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.method).toBe('patch');
    expect(req.body).toBeUndefined();
    expect(b.status).toBe('disputed');
  });
});

describe('getBookingHistory', () => {
  test('returns the raw status-change timeline array', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/history`);
      return {
        status: 200,
        data: {
          success: true,
          data: [
            { id: 'h1', status: 'PENDING', changedByRole: 'client', createdAt: 'x' },
            { id: 'h2', status: 'ACCEPTED', changedByRole: 'provider', createdAt: 'y' },
          ],
        },
      };
    };
    const history = await bookingService.getBookingHistory('bk-1');
    expect(history.map((h) => (h as any).id)).toEqual(['h1', 'h2']);
  });

  test('a non-array response resolves to an empty list', async () => {
    route = () => ({ status: 200, data: { success: true, data: null } });
    await expect(bookingService.getBookingHistory('bk-1')).resolves.toEqual([]);
  });
});
