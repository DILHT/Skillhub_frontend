// __tests__/service/authService.test.ts
// Real-mode (adapter-mocked) coverage of every authService call:
// endpoint paths, request bodies, and response unwrapping.

import { authService, phoneToIdentifier } from '../../src/service/authService';
import { apiClient } from '../../src/service/api';
import { RecordedRequest, installAdapter, toRequest } from '../helpers/axiosMock';

let adapter: ReturnType<typeof makeAdapter>;
function makeAdapter(h: Parameters<typeof installAdapter>[1]) {
  return installAdapter(apiClient, h);
}

function lastRequest(): RecordedRequest {
  return toRequest(adapter.mock.calls[adapter.mock.calls.length - 1][0]);
}

const ok = (data: unknown = { success: true, message: 'ok', data: {} }) => ({ status: 200, data });

beforeEach(() => {
  adapter = makeAdapter(() => ok());
});

describe('registration', () => {
  test('registerStep1 posts to /auth/register/email with accepted flags and role', async () => {
    adapter = makeAdapter((config) => ({ status: 200, data: { message: 'OTP sent' } }));
    await authService.registerStep1({
      email: 'dev@example.com',
      password: 'Str0ngPass!',
      firstName: 'Dev',
      lastName: 'User',
      role: 'client',
    });
    const req = lastRequest();
    expect(req.method).toBe('post');
    expect(req.fullUrl).toBe('https://skillhub-backend-3pqd.onrender.com/api/v1/auth/register/email');
    expect(req.body).toEqual({
      email: 'dev@example.com',
      password: 'Str0ngPass!',
      firstName: 'Dev',
      lastName: 'User',
      role: 'client',
      acceptedTerms: true,
      acceptedPrivacy: true,
    });
  });

  test('registerByPhone posts phone + role and maps provider role through unchanged', async () => {
    await authService.registerByPhone({
      phone: '+265991234567',
      password: 'x',
      firstName: 'A',
      lastName: 'B',
      role: 'provider',
    });
    const req = lastRequest();
    expect(req.fullUrl).toContain('/auth/register/phone');
    expect((req.body as any).phone).toBe('+265991234567');
    expect((req.body as any).role).toBe('provider');
  });
});

describe('login paths', () => {
  test('login posts email + password to /auth/login/email', async () => {
    adapter = makeAdapter((config) => ({
      status: 200,
      data: {
        success: true,
        data: { accessToken: 'at', refreshToken: 'rt', user: { id: 'u1', role: 'CLIENT' } },
      },
    }));
    const res = await authService.login({ email: 'a@b.c', password: 'pw' });
    expect(lastRequest().fullUrl).toContain('/auth/login/email');
    // envelope is unwrapped by the interceptor, so response.data IS the payload
    expect(res).toEqual({ accessToken: 'at', refreshToken: 'rt', user: { id: 'u1', role: 'CLIENT' } });
  });

  test('loginByPhone mirrors the email contract on /auth/login/phone', async () => {
    await authService.loginByPhone({ phone: '+265991234567', password: 'pw' });
    const req = lastRequest();
    expect(req.fullUrl).toContain('/auth/login/phone');
    expect(req.body).toEqual({ phone: '+265991234567', password: 'pw' });
  });

  test('a 403 (unverified account) rejects with the server message and status', async () => {
    adapter = makeAdapter((config) => ({ status: 403, data: { message: 'Account not verified' } }));
    await expect(authService.login({ email: 'a@b.c', password: 'pw' })).rejects.toMatchObject({
      message: 'Account not verified',
      status: 403,
    });
  });
});

describe('OTP flows', () => {
  test('verifyEmailOTP posts email + otp to /auth/verify/email/otp', async () => {
    await authService.verifyEmailOTP({ email: 'a@b.c', otp: '123456' });
    const req = lastRequest();
    expect(req.fullUrl).toContain('/auth/verify/email/otp');
    expect(req.body).toEqual({ email: 'a@b.c', otp: '123456' });
  });

  test('resendOTP targets the EMAIL identifier', async () => {
    await authService.resendOTP('a@b.c');
    const req = lastRequest();
    expect(req.fullUrl).toContain('/auth/register/resend-otp');
    expect(req.body).toEqual({ type: 'email', identifier: 'a@b.c' });
  });

  test('resendPhoneOTP targets the raw PHONE as identifier', async () => {
    await authService.resendPhoneOTP('+265991234567');
    const req = lastRequest();
    expect(req.body).toEqual({ type: 'phone', identifier: '+265991234567' });
  });

  test('phoneToIdentifier strips non-digits into the backend identity', () => {
    expect(phoneToIdentifier('+265 (991) 234-567')).toBe('phone_265991234567@skillhub.local');
    expect(phoneToIdentifier('')).toBe('phone_@skillhub.local');
  });
});

describe('profile', () => {
  test('getProfile unwraps nested user objects', async () => {
    adapter = makeAdapter((config) => ({
      status: 200,
      data: {
        success: true,
        data: { user: { id: 'u9', fullName: 'Dev User' } },
      },
    }));
    const user = await authService.getProfile();
    expect(lastRequest().fullUrl).toContain('/auth/profile');
    expect(user).toEqual({ id: 'u9', fullName: 'Dev User' });
  });

  test('getProfile falls back to the bare payload when there is no user key', async () => {
    adapter = makeAdapter(() => ({ status: 200, data: { success: true, data: { id: 'u9' } } }));
    const user = await authService.getProfile();
    expect(user).toEqual({ id: 'u9' });
  });

  test('updateProfile PUTs to /auth/profile and unwraps .user', async () => {
    adapter = makeAdapter((config) => ({
      status: 200,
      data: { success: true, data: { user: { id: 'u1', firstName: 'New' } } },
    }));
    const user = await authService.updateProfile({ firstName: 'New', bio: 'hi' });
    expect(lastRequest().method).toBe('put');
    expect(lastRequest().body).toEqual({ firstName: 'New', bio: 'hi' });
    expect(user).toEqual({ id: 'u1', firstName: 'New' });
  });

  test('changeMyRole PUTs role: both to /users/me/role', async () => {
    adapter = makeAdapter((config) => ({
      status: 200,
      data: { success: true, data: { user: { id: 'u1', role: 'both' } } },
    }));
    const user = await authService.changeMyRole('both');
    expect(lastRequest().fullUrl).toContain('/users/me/role');
    expect(lastRequest().body).toEqual({ role: 'both' });
    expect(user.role).toBe('both');
  });
});

describe('password reset', () => {
  test('forgotPassword posts { email }', async () => {
    await authService.forgotPassword('a@b.c');
    expect(lastRequest().fullUrl).toContain('/auth/password/forgot');
    expect(lastRequest().body).toEqual({ email: 'a@b.c' });
  });

  test('resetPassword maps newPassword/confirmPassword field names exactly', async () => {
    await authService.resetPassword({
      email: 'a@b.c',
      token: 'tok',
      newPassword: 'N3wPass!!',
      confirmPassword: 'N3wPass!!',
    });
    expect(lastRequest().fullUrl).toContain('/auth/password/reset');
    expect(lastRequest().body).toEqual({
      email: 'a@b.c',
      token: 'tok',
      newPassword: 'N3wPass!!',
      confirmPassword: 'N3wPass!!',
    });
  });
});

describe('account deletion', () => {
  test('requestAccountDeletion posts the password and returns message + deletionToken', async () => {
    adapter = makeAdapter(() => ({
      status: 200,
      data: { success: true, data: { message: 'Check your email', deletionToken: 'DT' } },
    }));
    const res = await authService.requestAccountDeletion('pw');
    expect(lastRequest().body).toEqual({ password: 'pw' });
    expect(res).toEqual({ message: 'Check your email', deletionToken: 'DT' });
  });

  test('requestAccountDeletion tolerates a sparse body with defaults', async () => {
    adapter = makeAdapter(() => ({ status: 200, data: { success: true, data: {} } }));
    const res = await authService.requestAccountDeletion('pw');
    expect(res).toEqual({ message: 'Deletion request submitted', deletionToken: '' });
  });

  test('confirmAccountDeletion posts deletionToken + confirmationCode and returns message', async () => {
    adapter = makeAdapter(() => ({
      status: 200,
      data: { success: true, data: { message: 'Account deleted' } },
    }));
    const msg = await authService.confirmAccountDeletion('DT', '123456');
    expect(lastRequest().fullUrl).toContain('/auth/account/delete');
    expect(lastRequest().body).toEqual({ deletionToken: 'DT', confirmationCode: '123456' });
    expect(msg).toBe('Account deleted');
  });
});

describe('misc', () => {
  test('logout POSTs /auth/logout', async () => {
    await authService.logout();
    expect(lastRequest().method).toBe('post');
    expect(lastRequest().fullUrl).toContain('/auth/logout');
  });

  test('refreshToken wraps the refresh payload in { refreshToken }', async () => {
    await authService.refreshToken('rt-token');
    expect(lastRequest().body).toEqual({ refreshToken: 'rt-token' });
  });
});
