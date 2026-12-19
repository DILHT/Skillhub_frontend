// src/service/authService.ts
// Added: resendOTP() for the OTP screen resend button
// Removed: all console.log statements

import { apiClient } from './api';
import { AuthResponse, RegisterResponse, RefreshResponse, User } from '../types/user.types';

function toBackendRegisterRole(role: 'client' | 'provider') {
  return role === 'provider' ? 'provider' : 'client';
}

// Phone-first auth (NEARBY): the backend maps a phone registration onto a
// synthetic identity `phone_<digits>@skillhub.local` (auth.controller.ts
// registerByPhone) and runs the standard OTP flow against it. Verification
// and resend stay keyed off that identifier — the frontend derives it
// deterministically and never shows it to the user.
export function phoneToIdentifier(phone: string): string {
  return `phone_${phone.replace(/\D/g, '')}@skillhub.local`;
}

export const authService = {

  // POST /auth/register/email
  registerStep1: async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: 'client' | 'provider';
  }): Promise<RegisterResponse> => {
    const response = await apiClient.post<RegisterResponse>('/auth/register/email', {
      email: data.email,
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      role: toBackendRegisterRole(data.role),
      acceptedTerms: true,
      acceptedPrivacy: true,
    });
    return response.data;
  },

  // POST /auth/register/phone — same contract as email registration but
  // addressed by phone number. OTP delivery and verification follow the
  // backend's synthetic-identity flow (see phoneToIdentifier).
  registerByPhone: async (data: {
    phone: string;
    password: string;
    firstName: string;
    lastName: string;
    role: 'client' | 'provider';
  }): Promise<RegisterResponse> => {
    const response = await apiClient.post<RegisterResponse>('/auth/register/phone', {
      phone: data.phone,
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      role: toBackendRegisterRole(data.role),
      acceptedTerms: true,
      acceptedPrivacy: true,
    });
    return response.data;
  },

  // POST /auth/login/phone — mirrors login/email; backend resolves the
  // phone to its stored identity. Same LoginResponse shape (incl. possible
  // 403 when the account isn't OTP-verified yet).
  loginByPhone: async (data: {
    phone: string;
    password: string;
  }): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/login/phone', {
      phone: data.phone,
      password: data.password,
    });
    return response.data;
  },

  // POST /auth/register/resend-otp — re-sends the phone verification code.
  // Body: { type: 'phone', identifier: phone }. Throws 429 when retried too fast.
  resendPhoneOTP: async (phone: string): Promise<void> => {
    await apiClient.post('/auth/register/resend-otp', {
      type: 'phone',
      identifier: phone,
    });
  },

  // POST /auth/verify/email/otp
  verifyEmailOTP: async (data: {
    email: string;
    otp: string;
  }): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/verify/email/otp', {
      email: data.email,
      otp: data.otp,
    });
    return response.data;
  },

  // Resend email verification OTP.
  // POST /auth/register/resend-otp — re-sends the email verification code.
  // Backend body: { type: 'email' | 'phone', identifier: string } (202).
  // Throws 429 if retried too fast (resend-otp rate limit).
  resendOTP: async (email: string): Promise<void> => {
    await apiClient.post('/auth/register/resend-otp', {
      type: 'email',
      identifier: email,
    });
  },

  // POST /auth/login/email
  login: async (data: {
    email: string;
    password: string;
  }): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/login/email', {
      email: data.email,
      password: data.password,
    });
    return response.data;
  },

  // GET /auth/profile
  getProfile: async (): Promise<User> => {
    const response = await apiClient.get('/auth/profile');
    const data = response.data as any;
    return data?.user ?? data;
  },

  // PUT /auth/profile
  updateProfile: async (data: {
    firstName?: string;
    lastName?: string;
    bio?: string;
    avatar?: string;
  }): Promise<User> => {
    const response = await apiClient.put('/auth/profile', data);
    const d = response.data as any;
    return d?.user ?? d;
  },

  // POST /media/avatar — multipart upload (local-backend addition, mirrored
  // in the partner handover doc). Returns the public URL to store as avatar.
  uploadAvatar: async (img: { uri: string; fileName: string; type: string }): Promise<string> => {
    const form = new FormData();
    form.append('avatar', { uri: img.uri, name: img.fileName, type: img.type } as any);
    const response = await apiClient.post('/media/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    const data = response.data as any;
    return data?.avatarUrl ?? data?.avatar_url ?? '';
  },

  // PUT /users/me/role — self-service role change. Backend only allows
  // upgrading to 'both': client → both, provider → both. Returns UserProfileDto.
  changeMyRole: async (role: 'both'): Promise<User> => {
    const response = await apiClient.put('/users/me/role', { role });
    const d = response.data as any;
    return d?.user ?? d;
  },

  // POST /auth/token/refresh
  refreshToken: async (refreshToken: string): Promise<RefreshResponse> => {
    const response = await apiClient.post<RefreshResponse>('/auth/token/refresh', {
      refreshToken,
    });
    return response.data;
  },

  // POST /auth/password/forgot
  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/auth/password/forgot', { email });
    return response.data;
  },

  // POST /auth/password/reset  — field names from backend ResetPasswordRequest DTO
  resetPassword: async (data: {
    email: string;
    token: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> => {
    const response = await apiClient.post('/auth/password/reset', {
      email: data.email,
      token: data.token,
      newPassword: data.newPassword,
      confirmPassword: data.confirmPassword,
    });
    return response.data;
  },

  // POST /auth/logout
  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
  },

  // POST /auth/account/delete/request — password is verified server-side,
  // the account is marked for deletion and an OTP confirmation code is
  // emailed. Returns { message, deletionToken } (RequestAccountDeletionResponse).
  requestAccountDeletion: async (password: string): Promise<{
    message: string;
    deletionToken: string;
  }> => {
    const response = await apiClient.post('/auth/account/delete/request', {
      password,
    });
    const data = response.data as any;
    return {
      message: data?.message ?? 'Deletion request submitted',
      deletionToken: data?.deletionToken ?? '',
    };
  },

  // POST /auth/account/delete — confirm with the emailed code.
  // Body: { deletionToken, confirmationCode } → { message }.
  // Afterwards the caller must clear local auth state.
  confirmAccountDeletion: async (deletionToken: string, confirmationCode: string): Promise<string> => {
    const response = await apiClient.post('/auth/account/delete', {
      deletionToken,
      confirmationCode,
    });
    const data = response.data as any;
    return data?.message ?? 'Account deleted';
  },
};
