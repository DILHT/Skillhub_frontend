// __tests__/store/authStore.test.ts
// Zustand unit tests: login state transitions, role change to "both",
// logout clearing everything + the logout reason, and AsyncStorage persistence.

import { useAuthStore } from '../../src/store/authStore';
import { AsyncStorage } from '../helpers/asyncStorageProbe';

function resetState() {
  useAuthStore.setState({
    user: null,
    token: null,
    isAuthenticated: false,
    role: null,
    logoutReason: null,
    activeMode: 'client',
  } as any);
}

beforeEach(() => {
  resetState();
  (AsyncStorage.setItem as jest.Mock).mockClear();
  (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
});

const demoUser = {
  id: 'u1',
  role: 'provider' as const,
  firstName: 'Dev',
  lastName: 'User',
};

describe('setUser', () => {
  test('stores user + token and flips to authenticated', () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok-123');
    const s = useAuthStore.getState();
    expect(s.user).toMatchObject({ id: 'u1' });
    expect(s.token).toBe('tok-123');
    expect(s.isAuthenticated).toBe(true);
    expect(s.role).toBe('provider');
    // providers land in provider mode automatically
    expect(s.activeMode).toBe('provider');
  });

  test('client users land in client mode', () => {
    useAuthStore.getState().setUser({ ...demoUser, role: 'client' } as any, 'tok');
    expect(useAuthStore.getState().activeMode).toBe('client');
  });
});

describe('updateToken', () => {
  test('swaps the access token without touching user data', () => {
    useAuthStore.getState().setUser(demoUser as any, 'first');
    useAuthStore.getState().updateToken('refreshed');
    const s = useAuthStore.getState();
    expect(s.token).toBe('refreshed');
    expect(s.user?.id).toBe('u1');
    expect(s.isAuthenticated).toBe(true);
  });
});

describe('updateUser', () => {
  test('patches the signed-in user without clearing auth', () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok');
    useAuthStore.getState().updateUser({ bio: 'hello' });
    const s = useAuthStore.getState();
    expect(s.user).toMatchObject({ id: 'u1', bio: 'hello' });
    expect(s.user?.firstName).toBe('Dev');
  });

  test('is a no-op when no user is signed in', () => {
    useAuthStore.getState().updateUser({ bio: 'x' });
    expect(useAuthStore.getState().user).toBeNull();
  });
});

describe('setRole — "both" upgrade', () => {
  test('updates the top-level role AND user.role (navigators read state.role)', () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok');
    useAuthStore.getState().setRole('both');
    const s = useAuthStore.getState();
    expect(s.role).toBe('both');
    expect(s.user?.role).toBe('both');
  });

  test('keeps activeMode as-is so the user stays in the current tab', () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok');
    useAuthStore.getState().setActiveMode('provider');
    useAuthStore.getState().setRole('both');
    expect(useAuthStore.getState().activeMode).toBe('provider');
  });
});

describe('setActiveMode', () => {
  test('toggles between client and provider dashboards', () => {
    expect(useAuthStore.getState().activeMode).toBe('client');
    useAuthStore.getState().setActiveMode('provider');
    expect(useAuthStore.getState().activeMode).toBe('provider');
  });
});

describe('logout', () => {
  test('clears the user, token, role and records the reason', () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok');
    useAuthStore.getState().logout('Signed out manually');
    const s = useAuthStore.getState();
    expect(s.user).toBeNull();
    expect(s.token).toBeNull();
    expect(s.isAuthenticated).toBe(false);
    expect(s.role).toBeNull();
    expect(s.logoutReason).toBe('Signed out manually');
    expect(s.activeMode).toBe('client');
  });

  test('logout without a reason sets logoutReason to null', () => {
    useAuthStore.getState().logout();
    expect(useAuthStore.getState().logoutReason).toBeNull();
  });

  test('clearLogoutReason resets the banner state', () => {
    useAuthStore.getState().logout('expired');
    useAuthStore.getState().clearLogoutReason();
    expect(useAuthStore.getState().logoutReason).toBeNull();
  });
});

describe('persistence', () => {
  test('writes the auth slice to AsyncStorage under skillhub-auth (partialized)', async () => {
    useAuthStore.getState().setUser(demoUser as any, 'tok-abc');
    // persist middleware writes asynchronously — give it a tick
    await new Promise((r) => setTimeout(r, 20));
    expect(AsyncStorage.setItem).toHaveBeenCalled();
    const [key, value] = (AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)!;
    expect(key).toBe('skillhub-auth');
    const parsed = JSON.parse(value);
    // only the allow-listed fields persist — no isHydrated/logoutReason noise
    const state = parsed.state ?? parsed;
    expect(state).toMatchObject({
      token: 'tok-abc',
      isAuthenticated: true,
      role: 'provider',
      activeMode: 'provider',
    });
    expect(state.isHydrated).toBeUndefined();
  }, 10000);
});

describe('setHydrated', () => {
  test('marks rehydration complete', () => {
    useAuthStore.setState({ isHydrated: false } as any);
    useAuthStore.getState().setHydrated();
    expect(useAuthStore.getState().isHydrated).toBe(true);
  });
});
