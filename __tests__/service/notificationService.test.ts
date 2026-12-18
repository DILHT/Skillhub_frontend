// __tests__/service/notificationService.test.ts
// Notification list/count/read endpoints + UPPERCASE normalization.

import { notificationService } from '../../src/service/notificationService';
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

describe('getNotifications', () => {
  test('GET /notifications/me with limit 50 and normalizes type/status to lowercase', async () => {
    route = (req) => {
      expect(req.params).toEqual({ limit: 50 });
      return {
        status: 200,
        data: {
          success: true,
          data: {
            notifications: [
              { id: 'n1', type: 'BOOKING_ACCEPTED', status: 'UNREAD', title: 't', body: 'b', createdAt: 'x' },
              { id: 'n2', type: 'system', status: 'READ', title: 't2', body: 'b2', createdAt: 'y' },
            ],
          },
        },
      };
    };
    const list = await notificationService.getNotifications();
    const req: RecordedRequest = toRequest(adapter.mock.calls[0][0]);
    expect(req.fullUrl).toBe(`${BASE}/notifications/me`);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ type: 'booking_accepted', status: 'unread' });
    expect(list[1]).toMatchObject({ type: 'system', status: 'read' });
  });

  test('falls back to a bare-array payload', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: [{ id: 'n9', type: 'PAYMENT', status: 'UNREAD' }] },
    });
    const list = await notificationService.getNotifications();
    expect(list).toHaveLength(1);
    expect(list[0].type).toBe('payment');
  });

  test('a null payload resolves to an empty list', async () => {
    route = () => ({ status: 200, data: { success: true, data: null } });
    expect(await notificationService.getNotifications()).toEqual([]);
  });
});

describe('getUnreadCount', () => {
  test('reads unreadCount and defaults to 0', async () => {
    route = (req) => {
      expect(req.fullUrl).toBe(`${BASE}/notifications/me/unread-count`);
      return { status: 200, data: { success: true, data: { unreadCount: 7 } } };
    };
    expect(await notificationService.getUnreadCount()).toBe(7);

    route = () => ({ status: 200, data: { success: true, data: {} } });
    expect(await notificationService.getUnreadCount()).toBe(0);
  });
});

describe('markAsRead / markAllAsRead', () => {
  test('PATCH /notifications/me/:id/read', async () => {
    await notificationService.markAsRead('n1');
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.method).toBe('patch');
    expect(req.fullUrl).toBe(`${BASE}/notifications/me/n1/read`);
  });

  test('PATCH /notifications/me/read-all', async () => {
    await notificationService.markAllAsRead();
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.method).toBe('patch');
    expect(req.fullUrl).toBe(`${BASE}/notifications/me/read-all`);
  });
});
