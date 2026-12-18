// __tests__/integration/authFlow.test.ts
// End-to-end auth session flow through the REAL api.ts interceptor chain with
// the network mocked at the axios adapter level:
//   1. login → token stored → authed profile fetch (Authorization header)
//   2. profile fetch hits an expired token → refresh → retried with new token
//   3. refresh fails → session torn down (store + storage + query cache)

import axios from 'axios';
import { queryClient, QUERY_CACHE_KEY } from '../../src/service/queryClient';
import { apiClient } from '../../src/service/api';
import { useAuthStore } from '../../src/store/authStore';
import { AsyncStorage } from '../helpers/asyncStorageProbe';
import { RecordedRequest, installAdapter, toRequest } from '../helpers/axiosMock';

const BASE = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

const USER = { id: 'u1', fullName: 'Chisomo Phiri', role: 'PROVIDER' };

beforeEach(() => {
  useAuthStore.setState({ user: null, token: null, isAuthenticated: false, role: null } as any);
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function loginSession() {
  // Step 1 — POST /auth/login/email returns the token pair
  let adapter = installAdapter(apiClient, (config) => {
    expect(toRequest(config).fullUrl).toBe(`${BASE}/auth/login/email`);
    return {
      status: 200,
      data: {
        success: true,
        message: 'Logged in',
        data: { accessToken: 'access-v1', refreshToken: 'refresh-v1', user: USER },
      },
    };
  });
  const res = await apiClient.post('/auth/login/email', { email: 'dev@example.com', password: 'pw' });
  expect(res.data).toMatchObject({ accessToken: 'access-v1' });

  // The hook layer persists the pair in the store + AsyncStorage
  useAuthStore.getState().setUser({ id: 'u1', role: 'provider' } as any, (res.data as any).accessToken);
  await AsyncStorage.setItem('refreshToken', 'refresh-v1');

  // Step 2 — authed profile fetch carries the Bearer token
  let profileHeader = '';
  adapter = installAdapter(apiClient, (config) => {
    profileHeader = String(toRequest(config).headers.Authorization ?? '');
    return { status: 200, data: { success: true, data: { user: USER } } };
  });
  const me = await apiClient.get('/auth/profile');
  expect(profileHeader).toBe('Bearer access-v1');
  expect(me.data).toMatchObject({ user: USER });
  return () => adapter;
}

test('login → token stored → authed profile fetch carries the session token', async () => {
  await loginSession();
  expect(useAuthStore.getState().isAuthenticated).toBe(true);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('refreshToken', 'refresh-v1');
});

describe('expired token → refresh → retry', () => {
  test('a 401 mid-flight refreshes and replays the original request', async () => {
    let adapterCalls: RecordedRequest[] = [];
    let call = 0;
    installAdapter(apiClient, (config) => {
      adapterCalls.push(toRequest(config));
      call += 1;
      if (call === 1) return { status: 401, data: { message: 'jwt expired' } };
      return { status: 200, data: { success: true, data: { bookings: [], total: 0 } } };
    });
    jest.spyOn(axios, 'post').mockResolvedValue({
      status: 200,
      data: { success: true, data: { accessToken: 'access-v2', expiresIn: 900 } },
    } as any);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('refresh-v1');

    // Session from the "login" step
    useAuthStore.getState().setUser({ id: 'u1', role: 'provider' } as any, 'access-v1');
    await AsyncStorage.setItem('refreshToken', 'refresh-v1');

    const res = await apiClient.get('/bookings/my', { params: { limit: 20 } });
    expect(res.status).toBe(200);
    expect(useAuthStore.getState().token).toBe('access-v2');

    expect(adapterCalls[0].headers.Authorization).toBe('Bearer access-v1');
    expect(adapterCalls[1].headers.Authorization).toBe('Bearer access-v2');
    // raw axios refresh call — bypasses the client, direct to the token endpoint
    expect(jest.spyOn(axios, 'post').mock.calls[0][0]).toBe(`${BASE}/auth/token/refresh`);
  });
});

describe('session teardown after a failed refresh', () => {
  test('forces logout, wipes zustand + query cache + storage keys', async () => {
    installAdapter(apiClient, () => ({ status: 401, data: {} }));
    jest.spyOn(axios, 'post').mockResolvedValue({
      status: 401,
      data: { message: 'Invalid refresh token' },
    } as any);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('dead-refresh');

    useAuthStore.getState().setUser({ id: 'u1', role: 'provider' } as any, 'access-v1');
    queryClient.setQueryData(['wallet'], { balance: 1 });
    expect(queryClient.getQueryData(['wallet'])).toBeDefined();

    await expect(apiClient.get('/wallets/me')).rejects.toMatchObject({
      message: 'Session expired. Please sign in again.',
      status: 401,
    });

    const s = useAuthStore.getState();
    expect(s.token).toBeNull();
    expect(s.user).toBeNull();
    expect(s.logoutReason).toBe('Session expired. Please sign in again.');
    expect(queryClient.getQueryData(['wallet'])).toBeUndefined();
    // storage.clear(): refreshToken + persisted query cache
    expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['refreshToken', QUERY_CACHE_KEY]);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
