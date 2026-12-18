// src/service/notificationService.ts
import { apiClient } from './api';

const IS_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === 'true';

// GET /notifications/me returns PaginatedNotificationsDto
// { notifications: [], total, unreadCount } — status/type are UPPERCASE enums
// on the backend, normalised to lowercase for the UI below.
export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  status: string;      // 'read' | 'unread'
  data?: any;
  createdAt: string;
}

// NotificationPreferenceDto — backend types are the same UPPERCASE enum of
// notification categories; flags per channel (in-app / email / push).
export interface NotificationPreference {
  type: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
}

const MOCK_NOTIFICATIONS: AppNotification[] = [
  { id: 'n1', type: 'booking_accepted', title: 'Booking accepted', body: 'Grace Gondwe accepted your cleaning booking.', status: 'unread', createdAt: new Date(Date.now() - 3600000).toISOString() },
  { id: 'n2', type: 'payment', title: 'Wallet top-up successful', body: 'NGN 50,000 was added to your wallet.', status: 'unread', createdAt: new Date(Date.now() - 86400000).toISOString() },
  { id: 'n3', type: 'booking_request', title: 'Booking reminder', body: 'Your plumbing appointment is tomorrow at 14:00.', status: 'read', createdAt: new Date(Date.now() - 172800000).toISOString() },
  { id: 'n4', type: 'system', title: 'Welcome to NEARBY', body: 'Find trusted service providers near you.', status: 'read', createdAt: new Date(Date.now() - 604800000).toISOString() },
];

function mockDelay(ms = 400) {
  return new Promise((r) => setTimeout(r, ms));
}

// Normalize backend UPPERCASE status/type to lowercase for the UI
function normalize(n: any): AppNotification {
  return {
    ...n,
    type: (n.type ?? '').toLowerCase(),
    status: (n.status ?? 'unread').toLowerCase(),
  };
}

export const notificationService = {
  // GET /notifications/me
  getNotifications: async (): Promise<AppNotification[]> => {
    if (IS_MOCK) {
      await mockDelay();
      return MOCK_NOTIFICATIONS;
    }
    const response = await apiClient.get('/notifications/me', {
      params: { limit: 50 },
    });
    const data = response.data as any;
    const list = data?.notifications ?? data ?? [];
    return Array.isArray(list) ? list.map(normalize) : [];
  },

  // GET /notifications/me/unread-count
  getUnreadCount: async (): Promise<number> => {
    if (IS_MOCK) {
      await mockDelay(200);
      return MOCK_NOTIFICATIONS.filter((n) => n.status === 'unread').length;
    }
    const response = await apiClient.get('/notifications/me/unread-count');
    const data = response.data as any;
    return data?.unreadCount ?? 0;
  },

  // PATCH /notifications/me/:id/read
  markAsRead: async (id: string): Promise<void> => {
    if (IS_MOCK) {
      await mockDelay(150);
      return;
    }
    await apiClient.patch(`/notifications/me/${id}/read`);
  },

  // PATCH /notifications/me/read-all
  markAllAsRead: async (): Promise<void> => {
    if (IS_MOCK) {
      await mockDelay(200);
      return;
    }
    await apiClient.patch('/notifications/me/read-all');
  },

  // ── Push tokens (expo-notifications bridge) ───────────────────────────────
  // Backend contract (RegisterPushTokenRequest): { token, enabled? }.
  // Idempotent — re-registering the same token simply updates it.
  registerPushToken: async (token: string, enabled = true): Promise<void> => {
    if (IS_MOCK) {
      await mockDelay(150);
      return;
    }
    await apiClient.post('/notifications/me/push-token', { token, enabled });
  },

  // DELETE /notifications/me/push-token — log out / push opt-out
  removePushToken: async (): Promise<void> => {
    if (IS_MOCK) {
      await mockDelay(150);
      return;
    }
    await apiClient.delete('/notifications/me/push-token');
  },

  // ── Per-type preferences ──────────────────────────────────────────────────
  // GET /notifications/me/preferences → NotificationPreferenceDto[] (all types)
  getPreferences: async (): Promise<NotificationPreference[]> => {
    if (IS_MOCK) {
      await mockDelay(200);
      return [];
    }
    const response = await apiClient.get('/notifications/me/preferences');
    const data = response.data as any;
    return Array.isArray(data) ? data : (data?.preferences ?? []);
  },

  // PATCH /notifications/me/preferences/:type { inAppEnabled?, emailEnabled?,
  // pushEnabled? } — any subset: only the sending booleans change.
  setPreference: async (
    type: string,
    data: { inAppEnabled?: boolean; emailEnabled?: boolean; pushEnabled?: boolean }
  ): Promise<NotificationPreference> => {
    const response = await apiClient.patch(
      `/notifications/me/preferences/${type}`,
      data
    );
    return response.data as NotificationPreference;
  },

  // DELETE /notifications/me/:id — remove one from the list
  deleteNotification: async (id: string): Promise<void> => {
    if (IS_MOCK) {
      await mockDelay(150);
      return;
    }
    await apiClient.delete(`/notifications/me/${id}`);
  },
};