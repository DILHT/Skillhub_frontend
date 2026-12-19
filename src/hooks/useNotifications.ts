// src/hooks/useNotifications.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationService, NotificationPreference } from '../service/notificationService';

export function useNotifications() {
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationService.getNotifications,
  });

  const unreadCountQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationService.getUnreadCount,
    refetchInterval: 60000, // poll every 60s (respects backend rate limits)
  });

  const markAsRead = useMutation({
    mutationFn: notificationService.markAsRead,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: notificationService.markAllAsRead,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // DELETE /notifications/me/:id — dismiss one notification from the list
  const deleteNotification = useMutation({
    mutationFn: notificationService.deleteNotification,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // POST /notifications/me/push-token { token, enabled? } — idempotent
  // upsert of the current device token (expo-notifications push token).
  const registerPushToken = useMutation({
    mutationFn: (token: string) => notificationService.registerPushToken(token),
    retry: false,
  });

  // DELETE /notifications/me/push-token — call on logout / push opt-out
  const removePushToken = useMutation({
    mutationFn: () => notificationService.removePushToken(),
    retry: false,
  });

  return {
    notifications: notificationsQuery.data ?? [],
    isLoading: notificationsQuery.isLoading,
    isError: notificationsQuery.isError,
    refetch: notificationsQuery.refetch,
    isRefetching: notificationsQuery.isRefetching,
    unreadCount: unreadCountQuery.data ?? 0,
    markAsRead: markAsRead.mutate,
    markAllAsRead: markAllAsRead.mutate,
    deleteNotification: deleteNotification.mutate,
    registerPushToken: registerPushToken.mutate,
    removePushToken: removePushToken.mutate,
  };
}

// ── Per-type preferences ─────────────────────────────────────────────────────
const PREFERENCE_KEYS = {
  all: ['notification-preferences'] as const,
};

// GET /notifications/me/preferences → NotificationPreferenceDto[]
export function useNotificationPreferences() {
  return useQuery({
    queryKey: PREFERENCE_KEYS.all,
    queryFn: notificationService.getPreferences,
    staleTime: 5 * 60 * 1000,
  });
}

// PATCH /notifications/me/preferences/:type — any subset of channel flags
export function useUpdateNotificationPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      type,
      data,
    }: {
      type: string;
      data: { inAppEnabled?: boolean; emailEnabled?: boolean; pushEnabled?: boolean };
    }) => notificationService.setPreference(type, data),
    onMutate: async ({ type, data }) => {
      // Optimistic patch so toggles feel instant
      await qc.cancelQueries({ queryKey: PREFERENCE_KEYS.all });
      const previous = qc.getQueryData<NotificationPreference[]>(PREFERENCE_KEYS.all);
      qc.setQueryData<NotificationPreference[]>(PREFERENCE_KEYS.all, (old) =>
        (old ?? []).map((p) => (p.type === type ? { ...p, ...data } : p))
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(PREFERENCE_KEYS.all, ctx.previous);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: PREFERENCE_KEYS.all });
    },
  });
}