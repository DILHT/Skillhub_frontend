// __tests__/service/providerService.test.ts
// Provider-side coverage:
//   - PROVIDER_ACTIONS state machine (backend transition map mirrors it)
//   - transformProviderBooking (scheduledAt split, lowercase enums)
//   - every action endpoint + body (accept with quotedPrice, decline, start,
//     complete, provider-cancel)
//   - my services / profile / availability / discovery endpoints

import {
  providerService,
  canProviderAct,
  getProviderActions,
} from '../../src/service/providerService';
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
  jest.restoreAllMocks();
});

const dtoRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'bk-1',
  clientId: 'cl-1',
  providerId: 'pv-1',
  serviceId: 'svc-1',
  skillId: 'sk-1',
  title: 'Plumbing job',
  status: 'PENDING',
  pricingType: 'fixed',
  quotedPrice: 25000,
  currency: 'NGN',
  scheduledAt: '2026-07-20T09:30:00.000Z',
  paymentStatus: 'UNPAID',
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-07-01T00:00:00.000Z',
  ...overrides,
});

describe('provider booking state machine', () => {
  test('maps each status to exactly the actions the backend allows', () => {
    expect(getProviderActions('pending')).toEqual(['accept', 'decline', 'provider-cancel']);
    expect(getProviderActions('accepted')).toEqual(['start', 'provider-cancel']);
    expect(getProviderActions('in_progress')).toEqual(['complete']);
    for (const dead of ['declined', 'completed', 'cancelled', 'disputed']) {
      expect(getProviderActions(dead)).toEqual([]);
      expect(canProviderAct(dead)).toBe(false);
    }
    expect(canProviderAct('pending')).toBe(true);
    expect(canProviderAct('accepted')).toBe(true);
    expect(canProviderAct('in_progress')).toBe(true);
  });

  test('unknown backend statuses offer NO actions (fail-safe)', () => {
    expect(getProviderActions('NO_SHOW')).toEqual([]);
    expect(getProviderActions('EXPIRED')).toEqual([]);
    expect(getProviderActions(undefined)).toEqual([]);
    expect(canProviderAct('NO_SHOW')).toBe(false);
  });
});

describe('transformProviderBooking', () => {
  test('splits scheduledAt into date + time and lowercases enums', async () => {
    route = () => ({ status: 200, data: { success: true, data: dtoRow() } });
    const b = await providerService.getBookingById('bk-1');
    expect(b.scheduledDate).toBe('2026-07-20');
    expect(b.scheduledTime).toBe('09:30');
    expect(b.status).toBe('pending');
    expect(b.paymentStatus).toBe('unpaid');
  });

  test('defaults missing status/paymentStatus/isRemote safely', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: { id: 'bk-1', scheduledAt: '2026-07-20' } },
    });
    const b = await providerService.getBookingById('bk-1');
    expect(b.status).toBe('pending');
    expect(b.paymentStatus).toBe('unpaid');
    expect(b.isRemote).toBe(false);
  });
});

describe('incoming bookings list', () => {
  test('GET /bookings/provider/incoming with pagination + optional status filter', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/bookings/provider/incoming`);
      return {
        status: 200,
        data: { success: true, data: { bookings: [dtoRow(), dtoRow({ id: 'bk-2', status: 'ACCEPTED' })], total: 99 } },
      };
    };
    const { bookings, total } = await providerService.getIncomingBookings({ status: 'pending', limit: 25, offset: 25 });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.params).toEqual({ limit: 25, status: 'pending', offset: 25 });
    expect(total).toBe(99);
    expect(bookings.map((b) => b.status)).toEqual(['pending', 'accepted']);
  });

  test('defaults to limit 50 and no offset', async () => {
    await providerService.getIncomingBookings();
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.params).toEqual({ limit: 50 });
  });

  test('accepts a 403 for client-role accounts (PROVIDER/BOTH-only endpoint)', async () => {
    route = () => ({ status: 403, data: { message: 'Forbidden' } });
    await expect(providerService.getIncomingBookings()).rejects.toMatchObject({ status: 403 });
  });
});

describe('booking actions', () => {
  test('acceptBooking PATCHes /accept optionally with quotedPrice for negotiable services', async () => {
    route = (req) => ({
      status: 200,
      data: { success: true, data: dtoRow({ status: 'ACCEPTED', quotedPrice: 30000 }) },
    });
    const b = await providerService.acceptBooking('bk-1', { quotedPrice: 30000, providerNotes: 'ok' });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.method).toBe('patch');
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/accept`);
    expect(req.body).toEqual({ quotedPrice: 30000, providerNotes: 'ok' });
    expect(b.status).toBe('accepted');
  });

  test('acceptBooking with no options sends an empty body', async () => {
    await providerService.acceptBooking('bk-1');
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.body).toEqual({});
  });

  test('declineBooking PATCHes /decline with the reason', async () => {
    await providerService.declineBooking('bk-1', { reason: 'Out of town' });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/decline`);
    expect(req.body).toEqual({ reason: 'Out of town' });
  });

  test('startBooking PATCHes /start with no body (accepted → in_progress)', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: dtoRow({ status: 'IN_PROGRESS', startedAt: '2026-07-20T09:00:00Z' }) },
    });
    const b = await providerService.startBooking('bk-1');
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/start`);
    expect(b.status).toBe('in_progress');
    expect(b.startedAt).toBe('2026-07-20T09:00:00Z');
  });

  test('completeBooking PATCHes /complete (in_progress → completed)', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: dtoRow({ status: 'COMPLETED' }) },
    });
    const b = await providerService.completeBooking('bk-1', { providerNotes: 'Done' });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/complete`);
    expect(b.status).toBe('completed');
  });

  test('providerCancelBooking PATCHes /provider-cancel with a mandatory reason payload', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: dtoRow({ status: 'CANCELLED', cancellationReason: 'Sick' }) },
    });
    const b = await providerService.providerCancelBooking('bk-1', { reason: 'Sick' });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/bookings/bk-1/provider-cancel`);
    expect(req.body).toEqual({ reason: 'Sick' });
    expect(b.status).toBe('cancelled');
  });

  test('a transition against the server-side machine returns the backend 409', async () => {
    route = () => ({ status: 409, data: { message: 'Booking is not pending' } });
    // completing a PENDING booking must fail
    await expect(providerService.completeBooking('bk-1', {})).rejects.toMatchObject({
      status: 409,
      message: 'Booking is not pending',
    });
  });
});

describe('services owned by the provider', () => {
  test('getMyServices accepts plain-array and { services } payloads', async () => {
    route = () => ({ status: 200, data: { success: true, data: [{ id: 's1' }, { id: 's2' }] } });
    await expect(providerService.getMyServices()).resolves.toEqual([{ id: 's1' }, { id: 's2' }]);

    adapter = installAdapter(apiClient, () => ({
      status: 200,
      data: { success: true, data: { services: [{ id: 's3' }] } },
    }));
    await expect(providerService.getMyServices()).resolves.toEqual([{ id: 's3' }]);
  });

  test('createService POSTs /services with the full payload', async () => {
    route = (req) => {
      expect(req.body).toEqual({ skillId: 'sk-1', title: 'New', pricingType: 'fixed', basePrice: 100 });
      return { status: 200, data: { success: true, data: { id: 'svc-new' } } };
    };
    const s = await providerService.createService({ skillId: 'sk-1', title: 'New', pricingType: 'fixed', basePrice: 100 });
    expect(lastReq().fullUrl).toBe(`${BASE}/services`);
    expect(s.id).toBe('svc-new');
    function lastReq(): RecordedRequest {
      return toRequest(adapter.mock.calls[adapter.mock.calls.length - 1][0]);
    }
  });

  test('toggleServiceActive PATCHes /services/:id/toggle-active with no body', async () => {
    route = () => ({ status: 200, data: { success: true, data: { id: 'svc-1', isActive: false } } });
    const s = await providerService.toggleServiceActive('svc-1');
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.fullUrl).toBe(`${BASE}/services/svc-1/toggle-active`);
    expect(s.isActive).toBe(false);
  });
});

describe('provider profile', () => {
  test('getMyProviderProfile returns the { hasProfile, profile } shape', async () => {
    route = () => ({
      status: 200,
      data: {
        success: true,
        data: {
          hasProfile: true,
          profile: { id: 'pp-1', userId: 'u-1', badgeVerified: true, averageRating: 4.5 },
        },
      },
    });
    const res = await providerService.getMyProviderProfile();
    expect(res.hasProfile).toBe(true);
    expect(res.profile?.id).toBe('pp-1');
  });

  test('a bare ProviderProfileDto is wrapped as hasProfile: true', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: { id: 'pp-1' } },
    });
    const res = await providerService.getMyProviderProfile();
    expect(res.hasProfile).toBe(true);
    expect(res.profile).toMatchObject({ id: 'pp-1' });
  });

  test('an empty payload maps to hasProfile: false', async () => {
    route = () => ({ status: 200, data: { success: true, data: {} } });
    expect((await providerService.getMyProviderProfile()).hasProfile).toBe(false);
  });

  test('createProfile POSTs /providers/profile; updateProfile PUTs /providers/me/profile', async () => {
    await providerService.createProfile({ headline: 'Handyman' });
    expect(toRequest(adapter.mock.calls[0][0]).fullUrl).toBe(`${BASE}/providers/profile`);

    await providerService.updateProfile({ responseTimeMinutes: 20 });
    const req = toRequest(adapter.mock.calls[1][0]);
    expect(req.method).toBe('put');
    expect(req.fullUrl).toBe(`${BASE}/providers/me/profile`);
    expect(req.body).toEqual({ responseTimeMinutes: 20 });
  });

  test('setAvailabilityNow PUTs { isAvailableNow }', async () => {
    await providerService.setAvailabilityNow(true);
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.fullUrl).toBe(`${BASE}/providers/me/availability-now`);
    expect(req.body).toEqual({ isAvailableNow: true });
  });
});

describe('provider discovery (public endpoints)', () => {
  test('searchProviders forwards filters with a default limit of 20', async () => {
    route = (req) => {
      expect(req.params).toEqual({
        limit: 20,
        offset: 40,
        query: 'plumber',
        isAvailableNow: true,
        badgeVerified: false,
        minRating: 4,
      });
      return {
        status: 200,
        data: {
          success: true,
          data: { profiles: [{ id: 'pp-1', userId: 'u-1', badgeVerified: true }], total: 41 },
        },
      };
    };
    const res = await providerService.searchProviders({
      offset: 40,
      query: 'plumber',
      isAvailableNow: true,
      badgeVerified: false,
      minRating: 4,
    });
    expect(res.total).toBe(41);
    expect(res.profiles).toHaveLength(1);
  });

  test('getUserPublic maps the card with safe defaults', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/users/u-9/public`);
      return {
        status: 200,
        data: { success: true, data: { id: 'u-9', fullName: 'Grace Gondwe', avatarUrl: 'http://x', isOnline: 1 } },
      };
    };
    const card = await providerService.getUserPublic('u-9');
    expect(card).toEqual({
      id: 'u-9',
      fullName: 'Grace Gondwe',
      displayName: null,
      avatarUrl: 'http://x',
      isOnline: true,
    });
  });
});

describe('skills taxonomy', () => {
  test('getSkillCategories and getSkillsByCategory unwrap arrays', async () => {
    route = (req) => {
      if (req.fullUrl?.includes('/skills')) {
        return {
          status: 200,
          data: { success: true, data: [{ id: 'sk-1', name: 'Plumbing', isActive: true, requiresCertification: false }] },
        };
      }
      return {
        status: 200,
        data: { success: true, data: [{ id: 'cat-1', name: 'Home Services', slug: 'home-services', isActive: true }] },
      };
    };
    const cats = await providerService.getSkillCategories();
    const skills = await providerService.getSkillsByCategory('cat-1');
    expect(cats[0].id).toBe('cat-1');
    expect(skills[0].name).toBe('Plumbing');
    expect(toRequest(adapter.mock.calls[1][0]).fullUrl).toBe(`${BASE}/skill-categories/cat-1/skills`);
  });
});
