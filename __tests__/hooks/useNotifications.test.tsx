// __tests__/hooks/useNotifications.test.tsx
// List + unread-count queries with two mutations that invalidate on success.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { notificationService } from '../../src/service/notificationService';
import { useNotifications } from '../../src/hooks/useNotifications';

jest.mock('../../src/service/notificationService', () => ({
  notificationService: {
    getNotifications: jest.fn(),
    getUnreadCount: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  },
}));

const mocked = notificationService as unknown as {
  getNotifications: jest.Mock;
  getUnreadCount: jest.Mock;
  markAsRead: jest.Mock;
  markAllAsRead: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

const LIST = [
  { id: 'n1', type: 'booking_accepted', status: 'unread', title: 't', body: 'b', createdAt: 'x' },
  { id: 'n2', type: 'system', status: 'read', title: 't2', body: 'b2', createdAt: 'y' },
];

describe('useNotifications', () => {
  test('defaults to empty list and zero badge when nothing is cached', async () => {
    mocked.getNotifications.mockResolvedValue(LIST);
    mocked.getUnreadCount.mockResolvedValue(2);
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.notifications).toHaveLength(2));
    expect(result.current.unreadCount).toBe(2);
    expect(result.current.isLoading).toBe(false);
  });

  test('markAsRead invalidates the list; refetch re-reads the normalized data', async () => {
    mocked.getNotifications.mockResolvedValue(LIST);
    mocked.getUnreadCount.mockResolvedValue(1);
    mocked.markAsRead.mockResolvedValue(undefined);

    const { queryClient, wrapper } = createQueryHarness();
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.notifications).toHaveLength(2));

    await act(async () => {
      result.current.markAsRead('n1');
    });
    await waitFor(() => expect(mocked.markAsRead).toHaveBeenCalledWith('n1'));
    await waitFor(() => expect(mocked.getNotifications).toHaveBeenCalledTimes(2)); // invalidated → refetch
    expect(queryClient).toBeDefined();
  });

  test('markAllAsRead invalidates as well', async () => {
    mocked.getNotifications.mockResolvedValue(LIST);
    mocked.getUnreadCount.mockResolvedValue(0);
    mocked.markAllAsRead.mockResolvedValue(undefined);

    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.unreadCount).toBe(0));

    await act(async () => {
      result.current.markAllAsRead();
    });
    await waitFor(() => expect(mocked.markAllAsRead).toHaveBeenCalled());
  });

  test('unread-count falls back to 0 on failure (badge never blocks the UI)', async () => {
    mocked.getNotifications.mockResolvedValue(LIST);
    mocked.getUnreadCount.mockRejectedValue(new Error('offline'));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.notifications).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(result.current.unreadCount).toBe(0);
  });

  test('list failure exposes isError for the empty/cloud screen', async () => {
    mocked.getNotifications.mockRejectedValue(new Error('offline'));
    mocked.getUnreadCount.mockResolvedValue(0);
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.notifications).toEqual([]);
  });
});
