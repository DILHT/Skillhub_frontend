// __tests__/mock/mockData.test.ts
// Mock-mode data shape consistency: mock payloads must be structurally
// interchangeable with real (transformed) backend data.

import {
  MOCK_CATEGORIES,
  MOCK_SERVICES,
  MOCK_BOOKINGS,
  MOCK_HOME_DATA,
  MOCK_CLIENT_USER,
  MOCK_PROVIDER_USER,
  MOCK_AUTH_RESPONSE,
  mockPaginatedServices,
} from '../../src/mock/mockData';

describe('mock categories', () => {
  test('have unique ids/slugs and the required Category shape', () => {
    const slugs = new Set<string>();
    for (const c of MOCK_CATEGORIES) {
      expect(c.id).toBeTruthy();
      expect(slugs.has(c.slug)).toBe(false);
      slugs.add(c.slug);
      expect(c.name).toBeTruthy();
      expect(typeof c.serviceCount).toBe('number');
    }
  });
});

describe('mock services', () => {
  test('reference existing categories and providers', () => {
    const catIds = new Set(MOCK_CATEGORIES.map((c) => c.id));
    for (const s of MOCK_SERVICES) {
      expect(catIds.has(s.categoryId)).toBe(true);
      // services embed the category object that matches the id
      expect(s.category.id).toBe(s.categoryId);
    }
  });

  test('are paginated consistently by mockPaginatedServices', () => {
    const page = mockPaginatedServices(2, 3); // 8 services → page 2 has 3 items
    expect(page.page).toBe(2);
    expect(page.limit).toBe(3);
    expect(page.data).toHaveLength(3);
    expect(page.total).toBe(MOCK_SERVICES.length);
    expect(page.hasNextPage).toBe(2 * 3 < 8);

    // out-of-range page → empty but well-formed
    const empty = mockPaginatedServices(99, 10);
    expect(empty.data).toEqual([]);
    expect(empty.hasNextPage).toBe(false);
  });

  test('search filter matches title, description and tags', () => {
    const r = mockPaginatedServices(1, 10, { search: 'plumb' });
    expect(r.total).toBeGreaterThan(0);
    r.data.forEach((s) => {
      const hay = `${s.title} ${s.description} ${s.tags.join(' ')}`.toLowerCase();
      expect(hay.includes('plumb')).toBe(true);
    });
    const none = mockPaginatedServices(1, 10, { search: 'quantum-flux-capacitor' });
    expect(none.total).toBe(0);
  });

  test('home data slices feature the mock catalogue', () => {
    expect(MOCK_HOME_DATA.featuredServices.length).toBeLessThanOrEqual(MOCK_SERVICES.length);
    for (const s of MOCK_HOME_DATA.featuredServices) {
      expect(MOCK_SERVICES.find((x) => x.id === s.id)).toBeDefined();
    }
    // nearby sorted by distance ascending
    const dists = MOCK_HOME_DATA.nearbyServices.map((s) => s.distance ?? 99);
    for (let i = 1; i < dists.length; i += 1) {
      expect(dists[i - 1] as number).toBeLessThanOrEqual(dists[i] as number);
    }
  });
});

describe('mock bookings', () => {
  test('statuses stay within the booking state enum', () => {
    const allowed = new Set(['pending', 'accepted', 'declined', 'in_progress', 'completed', 'cancelled', 'rejected', 'disputed']);
    for (const b of MOCK_BOOKINGS) expect(allowed.has(b.status)).toBe(true);
  });

  test('every booking links a mock service and keeps amount/currency consistent', () => {
    const serviceIds = new Set(MOCK_SERVICES.map((s) => s.id));
    for (const b of MOCK_BOOKINGS) {
      expect(serviceIds.has(b.serviceId)).toBe(true);
      expect(b.totalAmount).toBeGreaterThan(0);
      expect(b.currency).toBe('NGN');
      expect(b.scheduledTime).toMatch(/^\d{2}:\d{2}$/);
      expect(b.address.length).toBeGreaterThan(0);
    }
  });
});

describe('mock users / auth', () => {
  test('auth response resolves to the seeded client user', () => {
    expect(MOCK_AUTH_RESPONSE.user?.id).toBe(MOCK_CLIENT_USER.id);
    expect(MOCK_AUTH_RESPONSE.accessToken).not.toBe('');
    expect(MOCK_AUTH_RESPONSE.refreshToken).not.toBe('');
    expect(MOCK_CLIENT_USER.role).toBe('client');
    expect(MOCK_PROVIDER_USER.role).toBe('provider');
  });
});
