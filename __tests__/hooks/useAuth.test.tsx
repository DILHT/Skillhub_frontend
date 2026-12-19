// __tests__/hooks/useAuth.test.tsx
// Flow tests for the auth hook with real react-query:
//   login (email + phone), OTP verification, registration + 409 recovery,
//   403 → redirect-to-verify, logout clearing store + query cache + storage.

import React from 'react';
import { waitFor, act } from '@testing-library/react-native';
import { AsyncStorage } from '../helpers/asyncStorageProbe';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { authService, phoneToIdentifier } from '../../src/service/authService';
import { useAuth } from '../../src/hooks/useAuth';
import { useAuthStore } from '../../src/store/authStore';
import { socketService } from '../../src/service/socketService';
import { storage } from '../../src/utils/storage';

jest.mock('../../src/service/authService', () => ({
  ...jest.requireActual('../../src/service/authService'),
  login: jest.fn(),
  loginByPhone: jest.fn(),
  registerStep1: jest.fn(),
  registerByPhone: jest.fn(),
  verifyEmailOTP: jest.fn(),
  getProfile: jest.fn(),
  logout: jest.fn(),
}));
jest.mock('../../src/service/socketService', () => ({
  socketService: { connect: jest.fn(), disconnect: jest.fn() },
}));

const mockedAuth = authService as unknown as {
  login: jest.Mock;
  loginByPhone: jest.Mock;
  registerStep1: jest.Mock;
  registerByPhone: jest.Mock;
  verifyEmailOTP: jest.Mock;
  getProfile: jest.Mock;
  logout: jest.Mock;
};

beforeEach(() => {
  useAuthStore.setState({
    user: null,
    token: null,
    isAuthenticated: false,
    role: null,
    logoutReason: null,
    activeMode: 'client',
  } as any);
  (AsyncStorage.setItem as jest.Mock).mockClear();
  (AsyncStorage.multiRemove as jest.Mock).mockClear();
});

function render(opts?: Parameters<typeof useAuth>[0], withQueryHarness = true) {
  const harness = withQueryHarness ? createQueryHarness() : { wrapper: undefined as any, queryClient: undefined as any };
  return {
    ...renderHook(() => useAuth(opts ?? {}), { wrapper: harness.wrapper as never }),
    queryClient: harness.queryClient as any,
  };
}

describe('login', () => {
  test('stores tokens + profile and connects the socket on success', async () => {
    mockedAuth.login.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: { id: 'u1', role: 'PROVIDER' },
    } as any);
    // GET /auth/profile enrichment
    mockedAuth.getProfile.mockResolvedValue({
      id: 'u1',
      fullName: 'Dev User',
      role: 'PROVIDER',
      avatarUrl: 'http://img/x.png',
      phoneVerified: true,
    } as any);

    const { result } = render();
    act(() => {
      result.current.login({ email: 'dev@example.com', password: 'pw' });
    });
    await waitFor(() => expect(mockedAuth.getProfile).toHaveBeenCalled());
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));

    const s = useAuthStore.getState();
    expect(s.token).toBe('access-token');
    // UPPERCASE backend role is normalized
    expect(s.role).toBe('provider');
    expect(s.user).toMatchObject({ id: 'u1', fullName: 'Dev User', avatar: 'http://img/x.png' });
    // refresh token persisted for the api interceptor's refresh flow
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('refreshToken', 'refresh-token');
    // socket keyed to the new session
    expect(jest.mocked(socketService.connect)).toHaveBeenCalledWith('access-token');
    expect(result.current.isLoggingIn).toBe(false);
    expect(result.current.loginError).toBeUndefined();
  });

  test('falls back to the token-response user when profile fetch fails', async () => {
    mockedAuth.login.mockResolvedValue({
      accessToken: 'a',
      refreshToken: 'r',
      user: { id: 'u2', role: 'client', emailVerified: true },
    } as any);
    mockedAuth.getProfile.mockRejectedValue(new Error('offline'));

    const { result } = render();
    act(() => {
      result.current.login({ email: 'x@y.z', password: 'pw' });
    });
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(useAuthStore.getState().user).toMatchObject({ id: 'u2', role: 'client' });
    expect(useAuthStore.getState().user?.isVerified).toBe(true);
  });

  test('routes phone logins through the phone endpoint', async () => {
    mockedAuth.loginByPhone.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' } as any);
    mockedAuth.getProfile.mockResolvedValue({ id: 'u1', role: 'client' } as any);

    const { result } = render();
    act(() => {
      result.current.login({ phone: '+265991234567', password: 'pw' } as any);
    });
    await waitFor(() => expect(mockedAuth.loginByPhone).toHaveBeenCalledWith({
      phone: '+265991234567',
      password: 'pw',
    }));
    expect(mockedAuth.login).not.toHaveBeenCalled();
  });

  test('invalid credentials (401) surface the server message and do NOT set auth', async () => {
    const err = Object.assign(new Error('Invalid credentials'), { status: 401 });
    mockedAuth.login.mockRejectedValue(err);

    const { result } = render();
    act(() => {
      result.current.login({ email: 'a@b.c', password: 'bad' });
    });
    await waitFor(() => expect(result.current.loginError).toBe('Invalid credentials'));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
  });

  test('403 (not verified) triggers the onEmailNotVerified redirect with the contact', async () => {
    const err = Object.assign(new Error('Account not verified'), { status: 403 });
    mockedAuth.login.mockRejectedValue(err);
    const onEmailNotVerified = jest.fn();

    const { result } = render({ onEmailNotVerified });
    act(() => {
      result.current.login({ email: 'dev@example.com', password: 'pw' });
    });
    await waitFor(() => expect(onEmailNotVerified).toHaveBeenCalledWith('dev@example.com'));

    // phone variant keys off the phone directly
    const onEmailNotVerifiedPhone = jest.fn();
    const { result: r2 } = render({ onEmailNotVerified: onEmailNotVerifiedPhone });
    act(() => {
      r2.current.login({ phone: '+265991234567', password: 'pw' } as any);
    });
    await waitFor(() =>
      expect(onEmailNotVerifiedPhone).toHaveBeenCalledWith('phone_265991234567@skillhub.local', '+265991234567')
    );
  });
});

describe('registration', () => {
  test('registerStep1 notifies the email screen on success and does not sign in', async () => {
    mockedAuth.registerStep1.mockResolvedValue({ message: 'OTP sent' } as any);
    const onRegisterSuccess = jest.fn();

    const { result } = render({ onRegisterSuccess });
    act(() => {
      result.current.registerStep1({
        email: 'dev@example.com', password: 'pw', firstName: 'Dev', lastName: 'User', role: 'client',
      });
    });
    await waitFor(() => expect(onRegisterSuccess).toHaveBeenCalledWith('dev@example.com', 'Dev', 'User', undefined));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  test('email 409 (response lost, account created) still forwards to the OTP screen', async () => {
    const err = Object.assign(new Error('User already exists'), { status: 409 });
    mockedAuth.registerStep1.mockRejectedValue(err);
    const onRegisterSuccess = jest.fn();

    const { result } = render({ onRegisterSuccess });
    act(() => {
      result.current.registerStep1({
        email: 'dev@example.com', password: 'pw', firstName: 'Dev', lastName: 'User', role: 'client',
      });
    });
    await waitFor(() => expect(onRegisterSuccess).toHaveBeenCalledWith('dev@example.com', 'Dev', 'User', undefined));
    expect(result.current.registerErrorStatus).toBe(409);
  });

  test('phone registration keys the OTP screen off the derived phone identity', async () => {
    mockedAuth.registerByPhone.mockResolvedValue({ message: 'OTP sent' } as any);
    const onRegisterSuccess = jest.fn();

    const { result } = render({ onRegisterSuccess });
    act(() => {
      result.current.registerPhone({
        phone: '+265991234567', password: 'pw', firstName: 'Dev', lastName: 'User', role: 'client',
      });
    });
    await waitFor(() =>
      expect(onRegisterSuccess).toHaveBeenCalledWith('phone_265991234567@skillhub.local', 'Dev', 'User', '+265991234567')
    );
    expect(mockedAuth.registerByPhone).toHaveBeenCalledWith({
      phone: '+265991234567', password: 'pw', firstName: 'Dev', lastName: 'User', role: 'client',
    });
  });
});

describe('verifyOTP', () => {
  test('signs the user in through the same handleAuthSuccess path', async () => {
    mockedAuth.verifyEmailOTP.mockResolvedValue({
      accessToken: 'a', refreshToken: 'r', user: { id: 'u3', role: 'CLIENT' },
    } as any);
    mockedAuth.getProfile.mockResolvedValue({ id: 'u3', fullName: 'A B', role: 'CLIENT' } as any);

    const { result } = render();
    act(() => {
      result.current.verifyOTP({ email: 'dev@example.com', otp: '123456' });
    });
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(useAuthStore.getState().role).toBe('client');
    expect(mockedAuth.verifyEmailOTP).toHaveBeenCalledWith({ email: 'dev@example.com', otp: '123456' });
  });

  test('bad codes surface via verifyError and keep the user signed out', async () => {
    mockedAuth.verifyEmailOTP.mockRejectedValue(Object.assign(new Error('Wrong code'), { status: 400 }));

    const { result } = render();
    act(() => {
      result.current.verifyOTP({ email: 'dev@example.com', otp: '000000' });
    });
    await waitFor(() => expect(result.current.verifyError).toBe('Wrong code'));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});

describe('logout', () => {
  test('clears store, socket, query cache and persisted storage', async () => {
    useAuthStore.setState({
      user: { id: 'u1', role: 'both' } as any,
      token: 'tok',
      isAuthenticated: true,
      role: 'both',
    } as any);
    mockedAuth.logout.mockResolvedValue(undefined);

    const { result, queryClient } = render();
    // Seed something in the cache so we can watch the wipe
    queryClient.setQueryData(['wallet'], { balance: 1 });
    expect(queryClient.getQueryData(['wallet'])).toBeDefined();

    await act(async () => {
      await result.current.logout();
    });

    const s = useAuthStore.getState();
    expect(s.user).toBeNull();
    expect(s.token).toBeNull();
    expect(s.isAuthenticated).toBe(false);
    expect(jest.mocked(socketService.disconnect)).toHaveBeenCalled();
    expect(queryClient.getQueryData(['wallet'])).toBeUndefined();
    // refresh token + React Query persistence both removed
    expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['refreshToken', 'skillhub-query-cache']);
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('skillhub-query-cache');
  });

  test('a failing backend logout still clears local state (never traps the user)', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as any, token: 'tok', isAuthenticated: true } as any);
    mockedAuth.logout.mockRejectedValue(new Error('offline'));

    const { result } = render();
    await act(async () => {
      await result.current.logout();
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
    // refreshToken is gone from storage even though the server call failed
    expect(AsyncStorage.multiRemove).toHaveBeenCalled();
    expect(storage.get).toBeDefined(); // storage module wired through
  });
});
