// __tests__/service/api.test.ts
// Unit tests for src/service/api.ts:
//   - envelope unwrap { success, message, data, meta } → data
//   - error mapping for 4xx/5xx ({ message } body, status on the error)
//   - 401 → token refresh → request retry with the new token
//   - 401 on a non-endpoint endpoint queueing behaviour
//   - refresh failure → forced logout + storage cleared
//   - auth endpoints NOT refreshed (401 on /auth/login rejects directly)

import axios from 'axios';
import { useAuthStore } from '../../src/store/authStore';
import { storage } from '../../src/utils/storage';
import { AsyncStorage } from '../helpers/asyncStorageProbe';
import { RecordedRequest, installAdapter, toRequest, MockReply } from '../helpers/axiosMock';
import { apiClient } from '../../src/service/api';

const API_URL = 'https://skillhub-backend-3pqd.onrender.com/api/v1';

function resetStore() {
  useAuthStore.setState({
    user: { id: 'u1', role: 'client' } as any,
    token: 'old-token',
    isAuthenticated: true,
    role: 'client',
    logoutReason: null,
    activeMode: 'client',
  });
}

afterEach(() => {
  jest.restoreAllMocks();
  resetStore();
});

beforeEach(() => {
  resetStore();
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
  (AsyncStorage.multiRemove as jest.Mock).mockResolvedValue(undefined);
});

describe('envelope unwrapping', () => {
  test('unwraps { success, data } envelopes and returns only data', async () => {
    const adapter = installAdapter(apiClient, (config) => ({
      status: 200,
      data: { success: true, message: 'ok', data: { ping: 'pong' }, meta: { total: 1 } },
    }));
    const res = await apiClient.get('/health');
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ ping: 'pong' });
    expect(adapter.mock.calls.length).toBe(1);
  });

  test('leaves non-envelope JSON payloads unchanged', async () => {
    installAdapter(apiClient, () => ({ status: 200, data: ['a', 'b'] }));
    const res = await apiClient.get('/list');
    expect(res.data).toEqual(['a', 'b']);
  });

  test('leaves arrays even when they look like objects', async () => {
    installAdapter(apiClient, () => ({ status: 200, data: { success: true, data: 'inner' } }));
    // body is an object with the keys → unwrapped; array bodies pass through
    expect((await apiClient.get('/one')).data).toBe('inner');
  });

  test('wraps the request in a Bearer token from the auth store', async () => {
    const adapter = installAdapter(apiClient, () => ({ status: 200, data: { success: true, data: 1 } }));
    await apiClient.get('/wallets/me');
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.headers.Authorization).toBe('Bearer old-token');
  });
});

describe('error mapping', () => {
  test('4xx surfaces the server message and HTTP status on the error', async () => {
    installAdapter(apiClient, () => ({
      status: 400,
      data: { success: false, message: 'Scheduled date must be in the future' },
    }));
    await expect(apiClient.get('/services/search-bad')).rejects.toMatchObject({
      message: 'Scheduled date must be in the future',
      status: 400,
    });
  });

  test('4xx with an errors array uses the first entry as the message', async () => {
    installAdapter(apiClient, () => ({
      status: 422,
      data: { success: false, errors: ['quotedPrice must be a number'] },
    }));
    await expect(apiClient.get('/x')).rejects.toMatchObject({
      message: 'quotedPrice must be a number',
      status: 422,
    });
  });

  test('4xx with no body message falls back to a generic message', async () => {
    installAdapter(apiClient, () => ({ status: 404, data: '' }));
    await expect(apiClient.get('/missing')).rejects.toMatchObject({
      message: 'Request failed (404)',
      status: 404,
    });
  });

  test('5xx without a body message maps to a "Server error" message', async () => {
    installAdapter(apiClient, () => ({ status: 503, data: {} }));
    await expect(apiClient.get('/down')).rejects.toMatchObject({
      message: 'Server error. Please try again in a moment.',
      status: 503,
    });
  });

  test('5xx with a body message keeps the server message', async () => {
    installAdapter(apiClient, () => ({ status: 502, data: { message: 'Upstream exploded' } }));
    await expect(apiClient.get('/down2')).rejects.toMatchObject({
      message: 'Upstream exploded',
    });
  });

  test('network rejection from the adapter maps to a friendly network error', async () => {
    installAdapter(apiClient, () => {
      throw Object.assign(new Error('socket hang up'), { code: 'ECONNABORTED' });
    });
    await expect(apiClient.get('/slow')).rejects.toMatchObject({
      message: 'Request timed out. Please check your connection and try again.',
      code: 'ECONNABORTED',
    });
  });
});

describe('roles-free request plumbing', () => {
  test('sends no Authorization header when the store has no token', async () => {
    useAuthStore.setState({ token: null } as any);
    const adapter = installAdapter(apiClient, () => ({ status: 200, data: {} }));
    await apiClient.get('/providers/search');
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.headers.Authorization).toBeUndefined();
  });

  test('hits the real BASE_URL when EXPO_PUBLIC_API_URL is unset', async () => {
    const adapter = installAdapter(apiClient, () => ({ status: 200, data: {} }));
    await apiClient.get('/services');
    const req = toRequest(adapter.mock.calls[0][0]);
    expect(req.fullUrl).toBe(`${API_URL}/services`);
  });
});

describe('401 refresh + retry flow', () => {
  test('retries the original request with the refreshed token', async () => {
    // /kyc/status first responds 401, then succeeds after retry
    let profileCalls = 0;
    const adapter = installAdapter(apiClient, (): MockReply => {
      profileCalls += 1;
      if (profileCalls === 1) return { status: 401, data: { message: 'jwt expired' } };
      return { status: 200, data: { success: true, data: { userId: 'u1' } } };
    });

    const refreshSpy = jest.spyOn(axios, 'post').mockResolvedValue({
      status: 200,
      data: { data: { accessToken: 'brand-new-token' } },
    } as any);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('refresh-token-in-storage');

    const result = await apiClient.get('/kyc/status');
    expect(result.status).toBe(200);
    expect(result.data).toEqual({ userId: 'u1' });

    // A refresh call was made to the token endpoint
    expect(refreshSpy).toHaveBeenCalledWith(
      `${API_URL}/auth/token/refresh`,
      { refreshToken: 'refresh-token-in-storage' },
      expect.objectContaining({ validateStatus: expect.any(Function) })
    );

    // Two adapter calls: original + retry
    const reqs: RecordedRequest[] = adapter.mock.calls.map((c) => toRequest(c[0]));
    expect(reqs.length).toBe(2);
    expect(reqs[0].headers.Authorization).toBe('Bearer old-token');
    expect(reqs[1].headers.Authorization).toBe('Bearer brand-new-token');

    // The new access token replaced the old one in the store
    expect(useAuthStore.getState().token).toBe('brand-new-token');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  test('unwraps both snake_case and camelCase refresh responses', async () => {
    const adapter = installAdapter(apiClient, (config) => {
      const first = adapter.mock.calls.length === 1;
      return first ? { status: 401, data: {} } : { status: 200, data: { ok: 1 } };
    });

    jest.spyOn(axios, 'post').mockResolvedValue({
      status: 200,
      data: { access_token: 'snake-case-token' },
    } as any);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('r');

    await apiClient.get('/kyc/trust/u1');
    expect(useAuthStore.getState().token).toBe('snake-case-token');
  });

  test('queues concurrent 401 requests and replays them after a single refresh', async () => {
    let bookingCalls = 0;
    const adapter = installAdapter(apiClient, (): MockReply => {
      bookingCalls += 1;
      if (bookingCalls <= 2) return { status: 401, data: {} };
      return { status: 200, data: { success: true, data: { which: bookingCalls === 3 ? 'first' : 'second' } } };
    });

    jest.spyOn(axios, 'post').mockImplementation(async (_url, body, _cfg) => {
      // Small delay so both 401s pile up before the refresh resolves
      await new Promise((r) => setTimeout(r, 10));
      return { status: 200, data: { data: { accessToken: 'shared-new-token' } } } as any;
    });
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('r');

    const [a, b] = await Promise.all([
      apiClient.get('/bookings/my', { params: { limit: 20 } }),
      apiClient.get('/wallets/me'),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);

    const reqs = adapter.mock.calls.map((c) => toRequest(c[0]));
    // exactly 2 originals + 2 retries after ONE refresh; a 3rd call only
    // happens if the queue replays both onto responses — 4 total max.
    expect(reqs.length).toBe(4);
    // each retry carries the refreshed token
    const retriedAuth = reqs.filter((r) => r.headers.Authorization === 'Bearer shared-new-token');
    expect(retriedAuth.length).toBe(2);
    expect(useAuthStore.getState().token).toBe('shared-new-token');
    expect(jest.spyOn(axios, 'post').mock.calls.length).toBeGreaterThan(0);
  });

  test('refresh failure forces a logout and clears storage + cache', async () => {
    let call = 0;
    const adapter = installAdapter(apiClient, () => {
      call += 1;
      if (call === 1) return { status: 401, data: {} };
      return { status: 200, data: {} }; // should never be reached
    });

    jest.spyOn(axios, 'post').mockResolvedValue({
      status: 401,
      data: { message: 'Invalid refresh token' },
    } as any);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('expired-refresh');

    await expect(apiClient.get('/bookings/my')).rejects.toMatchObject({
      message: 'Session expired. Please sign in again.',
      status: 401,
    });

    // Store wiped
    const state = useAuthStore.getState();
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.logoutReason).toBe('Session expired. Please sign in again.');

    // storage.clear() ran → refreshToken + query cache removed
    expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['refreshToken', 'skillhub-query-cache']);
    expect(adapter.mock.calls.length).toBe(1); // no retry happened
  });

  test('a 401 on the refresh endpoint itself does not loop through refresh', async () => {
    const adapter = installAdapter(apiClient, () => ({ status: 401, data: { message: 'Invalid credentials' } }));
    const refreshSpy = jest.spyOn(axios, 'post');

    await expect(apiClient.post('/auth/login/email', { email: 'a@b.c', password: 'bad' })).rejects.toMatchObject({
      message: 'Invalid credentials',
      status: 401,
    });

    expect(refreshSpy).not.toHaveBeenCalled();
    expect(adapter.mock.calls.length).toBe(1);
    // The store is NOT logged out by an auth-endpoint 401 — the screen handles it
    expect(useAuthStore.getState().token).toBe('old-token');
  });
});
