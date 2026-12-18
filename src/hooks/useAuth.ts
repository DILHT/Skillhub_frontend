// src/hooks/useAuth.ts
// Auth mutations are not retried because registration/verification are not idempotent.

import { useMutation } from '@tanstack/react-query';
import { authService, phoneToIdentifier } from '../service/authService';
import { socketService } from '../service/socketService';
import { useAuthStore } from '../store/authStore';
import { storage } from '../utils/storage';
import { clearQueryCache } from '../service/queryClient';
import { User } from '../types/user.types';

function normalizeUserRole(role: unknown): User['role'] {
  if (role === 'PROVIDER' || role === 'provider') return 'provider';
  if (role === 'BOTH' || role === 'both') return 'both';
  if (role === 'ADMIN' || role === 'admin') return 'admin';
  return 'client';
}

function buildUserFromAuthResponse(authUser: any): User {
  return {
    id: authUser?.id ?? '',
    email: authUser?.email,
    phone: authUser?.phone,
    fullName: authUser?.fullName,
    firstName: authUser?.firstName,
    lastName: authUser?.lastName,
    profilePicture: authUser?.profilePicture ?? authUser?.avatarUrl ?? null,
    avatar: authUser?.profilePicture ?? authUser?.avatarUrl ?? null,
    role: normalizeUserRole(authUser?.role),
    emailVerified: authUser?.emailVerified,
    phoneVerified: authUser?.phoneVerified,
    twoFactorEnabled: authUser?.twoFactorEnabled,
    isVerified: authUser?.emailVerified || authUser?.phoneVerified,
  };
}

async function handleAuthSuccess(
  data: { accessToken: string; refreshToken: string; user?: any },
  setUser: (user: User, token: string) => void
) {
  await storage.set('refreshToken', data.refreshToken);
  let user = buildUserFromAuthResponse(data.user);

  try {
    const fullProfile = await authService.getProfile();
    // GET /auth/profile returns the image as `avatarUrl` (and the minimal
    // token-response user as `profilePicture`) — keep both aliases fresh.
    const nextAvatar = fullProfile.avatarUrl ?? fullProfile.profilePicture ?? null;
    user = {
      ...user,
      ...fullProfile,
      role: normalizeUserRole(fullProfile.role),
      profilePicture: nextAvatar,
      avatar: nextAvatar,
      isVerified: fullProfile.emailVerified || fullProfile.phoneVerified,
    };
  } catch {
    // Non-fatal — use minimal user from token response
  }

  setUser(user, data.accessToken);
  socketService.connect(data.accessToken);
}

interface UseAuthOptions {
  onRegisterSuccess?: (email: string, firstName: string, lastName: string, phone?: string) => void;
  onEmailNotVerified?: (email: string, phone?: string) => void;
}

function maskEmail(email?: string) {
  if (!email) return undefined;
  const [name, domain] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, 2)}***@${domain}`;
}

function maskPhone(phone?: string) {
  if (!phone) return undefined;
  return `${phone.slice(0, 4)}***${phone.slice(-3)}`;
}

function getErrorDetails(error: unknown) {
  const err = error as Error & { status?: number; code?: string };
  return {
    message: err?.message ?? 'Unknown error',
    status: err?.status,
    code: err?.code,
  };
}

function logAuthEvent(event: string, details?: Record<string, unknown>) {
  if (!__DEV__) return;
  console.info(`[AUTH] ${event}`, details ?? {});
}

function logAuthError(event: string, error: unknown) {
  if (!__DEV__) return;
  console.warn(`[AUTH] ${event}`, getErrorDetails(error));
}

export function useAuth(options: UseAuthOptions = {}) {
  const { setUser, logout: clearStore } = useAuthStore();

  const loginMutation = useMutation({
    mutationFn: (data: { email?: string; phone?: string; password: string }) =>
      // Phone accounts resolve internally to the backend identity; email
      // accounts go through the classic email path.
      data.phone
        ? authService.loginByPhone({ phone: data.phone, password: data.password })
        : authService.login({ email: data.email!, password: data.password }),
    retry: false,
    onMutate: (variables) => {
      logAuthEvent('login:start', {
        email: maskEmail(variables.email),
        phone: maskPhone(variables.phone),
      });
    },
    onSuccess: async (data) => {
      logAuthEvent('login:success', { hasAccessToken: Boolean(data.accessToken) });
      await handleAuthSuccess(data, setUser);
    },
    onError: (error, variables) => {
      logAuthError('login:error', error);
      const err = error as any;
      // 403 means the account exists but its OTP isn't verified yet — take
      // the user to the OTP screen keyed on their contact method.
      if (err?.status === 403 && options.onEmailNotVerified) {
        if (variables.phone) {
          logAuthEvent('login:redirect-to-verify', { phone: maskPhone(variables.phone) });
          options.onEmailNotVerified(phoneToIdentifier(variables.phone), variables.phone);
        } else {
          logAuthEvent('login:redirect-to-verify', { email: maskEmail(variables.email) });
          options.onEmailNotVerified(variables.email!);
        }
      }
    },
  });

  const registerStep1Mutation = useMutation({
    mutationFn: (data: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      role: 'client' | 'provider';
    }) => authService.registerStep1(data),
    retry: false,
    onMutate: (variables) => {
      logAuthEvent('register:start', {
        email: maskEmail(variables.email),
        role: variables.role,
      });
    },
    onSuccess: (_data, variables) => {
      logAuthEvent('register:otp-sent', { email: maskEmail(variables.email) });
      options.onRegisterSuccess?.(variables.email, variables.firstName, variables.lastName);
    },
    onError: (error, variables) => {
      logAuthError('register:error', error);
      const err = error as any;
      // 409 means the first request reached the server (user + OTP created) but the
      // response was lost to a network error.  The account exists and an OTP was sent,
      // so forward the user to OTP verification instead of showing a dead-end error.
      if (err?.status === 409 && options.onRegisterSuccess) {
        logAuthEvent('register:already-exists-redirect-otp', { email: maskEmail(variables.email) });
        options.onRegisterSuccess(variables.email, variables.firstName, variables.lastName);
      }
    },
  });

  // Phone-first registration — same two-step path: the backend sends the
  // OTP; the OTP screen verifies against the backend's phone identity.
  const registerPhoneMutation = useMutation({
    mutationFn: (data: {
      phone: string;
      password: string;
      firstName: string;
      lastName: string;
      role: 'client' | 'provider';
    }) => authService.registerByPhone(data),
    retry: false,
    onMutate: (variables) => {
      logAuthEvent('register-phone:start', {
        phone: maskPhone(variables.phone),
        role: variables.role,
      });
    },
    onSuccess: (_data, variables) => {
      logAuthEvent('register-phone:otp-sent', { phone: maskPhone(variables.phone) });
      options.onRegisterSuccess?.(
        phoneToIdentifier(variables.phone),
        variables.firstName,
        variables.lastName,
        variables.phone
      );
    },
    onError: (error, variables) => {
      logAuthError('register-phone:error', error);
      const err = error as any;
      // Same 409 recovery as email registration: the account + OTP exist
      // but the response was lost — forward to OTP verification.
      if (err?.status === 409 && options.onRegisterSuccess) {
        logAuthEvent('register-phone:already-exists-redirect-otp', { phone: maskPhone(variables.phone) });
        options.onRegisterSuccess(
          phoneToIdentifier(variables.phone),
          variables.firstName,
          variables.lastName,
          variables.phone
        );
      }
    },
  });

  const verifyOTPMutation = useMutation({
    mutationFn: (data: { email: string; otp: string; firstName?: string; lastName?: string }) =>
      authService.verifyEmailOTP({ email: data.email, otp: data.otp }),
    retry: false,
    onMutate: (variables) => {
      logAuthEvent('verify-otp:start', {
        email: maskEmail(variables.email),
        otpLength: variables.otp.length,
      });
    },
    onSuccess: async (data) => {
      logAuthEvent('verify-otp:success', { hasAccessToken: Boolean(data.accessToken) });
      await handleAuthSuccess(data, setUser);
    },
    onError: (error) => {
      logAuthError('verify-otp:error', error);
    },
  });

  const handleLogout = async () => {
    logAuthEvent('logout:start');
    try { await authService.logout(); } catch {}
    socketService.disconnect();
    clearStore();
    // Both halves matter: storage.clear() removes the persisted copy,
    // clearQueryCache() also drops what is currently in memory.
    await clearQueryCache();
    await storage.clear();
    logAuthEvent('logout:complete');
  };

  return {
    login: loginMutation.mutate,
    isLoggingIn: loginMutation.isPending,
    loginError: loginMutation.error?.message,

    registerStep1: registerStep1Mutation.mutate,
    isRegistering: registerStep1Mutation.isPending,
    registerError: registerStep1Mutation.error?.message,
    registerErrorStatus: (registerStep1Mutation.error as any)?.status as number | undefined,

    registerPhone: registerPhoneMutation.mutate,
    isRegisteringPhone: registerPhoneMutation.isPending,
    registerPhoneError: registerPhoneMutation.error?.message,
    registerPhoneErrorStatus: (registerPhoneMutation.error as any)?.status as number | undefined,

    verifyOTP: verifyOTPMutation.mutate,
    isVerifying: verifyOTPMutation.isPending,
    verifyError: verifyOTPMutation.error?.message,

    logout: handleLogout,
  };
}
