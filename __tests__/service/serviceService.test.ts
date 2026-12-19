// __tests__/service/serviceService.test.ts
// transformService/transformCategory mapping + list/search/pagination params.

import { serviceService, transformService } from '../../src/service/serviceService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest, MockReply } from '../helpers/axiosMock';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

let adapter!: jest.Mock;
let route!: (req: RecordedRequest) => MockReply;

beforeEach(() => {
  route = () => ({ status: 200, data: { success: true, data: { services: [], total: 0 } } });
  adapter = installAdapter(apiClient, (config) => route(toRequest(config)));
});

afterEach(() => {
  jest.restoreAllMocks();
});

const dtoRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'svc-1',
  providerId: 'pv-1',
  skillId: 'sk-1',
  skillName: 'Plumbing',
  categoryId: 'cat-1',
  categoryName: 'Home Services',
  title: 'Pipe repairs',
  description: 'desc',
  pricingType: 'fixed',
  basePrice: 15000,
  currency: 'NGN',
  images: ['https://img/a.jpg'],
  tags: ['plumbing'],
  isActive: true,
  isFeatured: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('transformService', () => {
  test('maps the backend ServiceDto onto the frontend Service shape', () => {
    const s = transformService(dtoRow()) as any;
    expect(s.id).toBe('svc-1');
    expect(s.title).toBe('Pipe repairs');
    expect(s.category).toMatchObject({ id: 'cat-1', name: 'Home Services', slug: 'home-services' });
    expect(s.price).toBe(15000);
    expect(s.priceUnit).toBe('fixed');
    expect(s.currency).toBe('NGN');
    expect(s.images).toHaveLength(1);
    expect(s.tags).toEqual(['plumbing']);
    // trust data renders empty (backend only sends providerId) — never fake names
    expect(s.provider).toMatchObject({ id: 'pv-1', firstName: '', lastName: '', isVerified: false });
  });

  test('pricingType maps hourly/hour → "hour", negotiable and starting_from pass through', () => {
    expect(transformService(dtoRow({ pricingType: 'hourly' })).priceUnit).toBe('hour');
    expect(transformService(dtoRow({ pricingType: 'hour' })).priceUnit).toBe('hour');
    expect(transformService(dtoRow({ pricingType: 'negotiable' })).priceUnit).toBe('negotiable');
    expect(transformService(dtoRow({ pricingType: 'starting_from' })).priceUnit).toBe('starting_from');
  });

  test('unknown pricingType falls back to fixed', () => {
    expect(transformService(dtoRow({ pricingType: 'per_visit' })).priceUnit).toBe('fixed');
  });

  test('providerName splits into first/last; rating data is honoured when present', () => {
    const s = transformService(
      dtoRow({
        providerName: 'Grace Gondwe',
        averageRating: 4.8,
        totalReviews: 201,
        provider: { badgeVerified: true, responseTimeMinutes: 30, location: 'Mzuzu' },
      })
    ) as any;
    expect(s.provider.firstName).toBe('Grace');
    expect(s.provider.lastName).toBe('Gondwe');
    expect(s.provider.rating).toBe(4.8);
    expect(s.provider.reviewCount).toBe(201);
    expect(s.provider.isVerified).toBe(true);
    expect(s.provider.responseTime).toBe('Usually responds in 30 min');
  });

  test('guards non-array images/tags and missing prices', () => {
    const s = transformService(dtoRow({ images: 'nope', tags: undefined, basePrice: null })) as any;
    expect(s.images).toEqual([]);
    expect(s.tags).toEqual([]);
    expect(s.price).toBe(0);
  });
});

describe('getServices', () => {
  test('sends query/categoryId/price filters and page→offset math', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: { services: [dtoRow()], total: 11 } },
    });
    const page = await serviceService.getServices({ search: 'plumb', categoryId: 'cat-1', minPrice: 100, maxPrice: 999 });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.fullUrl).toBe(`${BASE}/services`);
    expect(req.params).toMatchObject({ query: 'plumb', categoryId: 'cat-1', minPrice: 100, maxPrice: 999 });
    expect(page.total).toBe(11);
    expect(page.hasNextPage).toBe(true);
    expect(page.data).toHaveLength(1);

    // page 2 → offset 10
    const p2 = await serviceService.getServices({ page: 2, limit: 10 });
    const req2 = adapter.mock.calls.map((c) => toRequest(c[0]))[1];
    expect(req2.params).toMatchObject({ offset: 10 });
    // 2 * 10 < 11 is false → no next page
    expect(p2.hasNextPage).toBe(false);
  });

  test('searchServices forwards the query through getServices', async () => {
    await serviceService.searchServices('cleaning', { limit: 5 });
    const req = adapter.mock.calls.map((c) => toRequest(c[0]))[0];
    expect(req.params).toMatchObject({ query: 'cleaning', limit: 5, offset: 0 });
  });

  test('tolerates a bare-array services payload', async () => {
    adapter = installAdapter(apiClient, () => ({
      status: 200,
      data: { success: true, data: [dtoRow({ id: 'svc-x' })] },
    }));
    const page = await serviceService.getServices();
    expect(page.data.map((x) => x.id)).toEqual(['svc-x']);
    expect(page.total).toBe(1);
  });
});

describe('getServiceById', () => {
  test('GETs /services/:id and transforms the DTO', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/services/svc-1`);
      return { status: 200, data: { success: true, data: dtoRow() } };
    };
    const s = await serviceService.getServiceById('svc-1');
    expect(s.id).toBe('svc-1');
    expect(s.title).toBe('Pipe repairs');
  });
});

describe('categories + home data', () => {
  test('getCategories maps SkillCategoryDto (iconUrl fallback, color by slug)', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/skill-categories`);
      return {
        status: 200,
        data: {
          success: true,
          data: [
            { id: 'c1', name: 'Home Services', slug: 'home-services' },
            { id: 'c2', name: 'Mystery', slug: 'unknown-slug', iconUrl: 'star' },
          ],
        },
      };
    };
    const cats = await serviceService.getCategories();
    expect(cats[0]).toMatchObject({ id: 'c1', icon: 'grid-outline', color: '#1B7A4E' });
    expect(cats[1]).toMatchObject({ id: 'c2', icon: 'star', color: '#6B7280' });
  });

  test('getHomeData fans out to categories + services and slices featured to 5', async () => {
    route = (req) => {
      if (req.fullUrl === `${BASE}/services`) {
        return { status: 200, data: { success: true, data: { services: [dtoRow(), dtoRow({ id: 'svc-2' })], total: 2 } } };
      }
      return {
        status: 200,
        data: { success: true, data: [{ id: 'c1', name: 'Home Services', slug: 'home-services' }] },
      };
    };
    const home = await serviceService.getHomeData();
    expect(home.featuredServices).toHaveLength(2);
    expect(home.nearbyServices).toHaveLength(2);
    expect(home.categories).toHaveLength(1);
    expect(home.recentlyViewed).toEqual([]);
  });
});

describe('recordView', () => {
  test('is a silent no-op (no network)', async () => {
    await expect(serviceService.recordView('svc-1')).resolves.toBeUndefined();
    expect(adapter.mock.calls.length).toBe(0);
  });
});
