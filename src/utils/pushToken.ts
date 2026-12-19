// src/utils/pushToken.ts
// Device push-token registration against POST /notifications/me/push-token
// (RegisterPushTokenRequest { token, enabled?}). Called once per login AND on
// app start when a session already exists — the backend stores the latest
// token per user, so re-registering is idempotent.

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { apiClient } from '../service/api';

export async function registerPushTokenIfPossible(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null; // push needs a physical device

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const asked = await Notifications.requestPermissionsAsync();
      status = asked.status;
    }
    if (status !== 'granted') return null;

    const devicePush = await Notifications.getDevicePushTokenAsync();
    const expoPush = await Notifications.getExpoPushTokenAsync().catch(() => null);
    // Native FCM/GCM token first (the backend's push-token endpoint is
    // provider-agnostic — we send whatever we can get)
    const token = (devicePush as any).data ?? expoPush?.data ?? null;
    if (!token) return null;

    await apiClient.post('/notifications/me/push-token', { token, enabled: true });
    return token;
  } catch {
    // Push registration must never break login — silently retry next start
    return null;
  }
}

export async function removePushToken(): Promise<void> {
  try {
    await apiClient.delete('/notifications/me/push-token');
  } catch {
    // best-effort on logout
  }
}

// Android 13+ needs a channel for notifications to be visible
export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('calls', {
      name: 'Calls',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [400, 200, 400, 200],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync('general', {
      name: 'NEARBY updates',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {
    // non-fatal
  }
}
