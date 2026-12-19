// src/service/bookingService.ts
// Corrected endpoint paths to match backend audit:
//   GET /bookings/my          (not GET /bookings)
//   POST /bookings
//   PATCH /bookings/:id/cancel
//   GET /bookings/:id

import { apiClient } from './api';
import {
  Booking,
  BookingStatus,
  BookingStatusHistoryEntry,
  CreateBookingRequest,
  PaymentStatus,
} from '../types/booking.types';
import { Service, ServiceProvider } from '../types/service.types';
import { MOCK_BOOKINGS } from '../mock/mockData';

// Booking API IS built on backend — switch IS_MOCK to false
// Keep true until SMTP is fixed and we can test end to end
const IS_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === 'true';;

function mockDelay(ms = 700): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The backend has two names for "the provider turned this down": the legacy
// client-side 'rejected' and the backend canonical 'declined'. Collapse both
// onto 'declined' so filters and badges only ever have to match one value.
function normalizeStatus(raw: unknown): BookingStatus {
  const value = String(raw ?? 'pending').toLowerCase();
  if (value === 'rejected') return 'declined';
  return value as BookingStatus;
}

function normalizePaymentStatus(raw: unknown): PaymentStatus {
  const value = String(raw ?? 'unpaid').toLowerCase();
  // Canonical backend values: unpaid | paid | refunded | partially_refunded.
  // 'pending' (older builds) = no money moved yet → 'unpaid'.
  // 'held' / 'released' (older builds) = money in / out of escrow → 'paid'.
  // Unknown values pass through so nothing silently claims payment state it
  // doesn't have — the UI renders them with a humanised label.
  if (value === 'pending') return 'unpaid';
  if (value === 'held' || value === 'released') return 'paid';
  return value as PaymentStatus;
}

// The backend BookingDto carries IDs only (serviceId, providerId, clientId)
// plus a denormalized `title`. Screens still want nested objects, so build
// safe placeholders here rather than letting every read site guess.
function buildServiceStub(raw: any): Service {
  return {
    id: raw.serviceId ?? '',
    title: raw.title ?? '',
    description: raw.description ?? '',
    categoryId: raw.categoryId ?? '',
    category: {
      id: raw.categoryId ?? '',
      name: raw.categoryName ?? '',
      slug: '',
      icon: 'grid-outline',
      color: '#6B7280',
      serviceCount: 0,
    },
    provider: buildProviderStub(raw),
    price: raw.quotedPrice ?? raw.escrowAmount ?? 0,
    priceUnit: 'fixed',
    currency: raw.currency ?? 'NGN',
    images: [],
    rating: 0,
    reviewCount: 0,
    isAvailable: true,
    location: raw.address ?? '',
    distance: null,
    tags: [],
    createdAt: raw.createdAt ?? '',
  };
}

function buildProviderStub(raw: any): ServiceProvider {
  return {
    id: raw.providerId ?? '',
    firstName: '',
    lastName: '',
    avatar: null,
    rating: 0,
    reviewCount: 0,
    isVerified: false,
    location: '',
    responseTime: '',
  };
}

// Maps the backend BookingDto to the shape the frontend screens expect.
// Backend sends scheduledAt (one ISO datetime) + UPPERCASE status.
// Frontend screens read scheduledDate, scheduledTime, and lowercase status.
function transformBooking(raw: any): Booking {
  const scheduledAt = raw.scheduledAt ?? '';
  const [datePart = '', timePartFull = ''] = String(scheduledAt).split('T');
  const scheduledTime = timePartFull.slice(0, 5); // 'HH:mm'

  return {
    ...raw,
    scheduledDate: datePart,
    scheduledTime,
    durationHours: raw.durationHours ?? 1,
    address: raw.address ?? '',
    status: normalizeStatus(raw.status),
    paymentStatus: normalizePaymentStatus(raw.paymentStatus),
    totalAmount: raw.quotedPrice ?? raw.escrowAmount ?? 0,
    currency: raw.currency ?? 'NGN',
    notes: raw.clientNotes ?? raw.description ?? '',
    // Backend gives IDs only — synthesise nested objects so screens never
    // dereference undefined. Real values arrive only if the DTO embeds them.
    service: raw.service ?? buildServiceStub(raw),
    provider: raw.provider ?? buildProviderStub(raw),
    client: raw.client ?? {
      id: raw.clientId ?? '',
      firstName: '',
      lastName: '',
      avatar: null,
    },
  };
}

export const bookingService = {

  // GET /bookings/my — client's own bookings
  // Paginated on the backend (BookingQueryDto: status/isRemote/scheduledAfter/
  // scheduledBefore/limit/offset); the backend's default limit is 20, so always
  // pass pagination explicitly or older bookings silently disappear.
  getMyBookings: async (params?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ bookings: Booking[]; total: number }> => {
    if (IS_MOCK) {
      await mockDelay();
      const filtered = params?.status
        ? MOCK_BOOKINGS.filter((b) => b.status === params.status)
        : MOCK_BOOKINGS;
      return { bookings: filtered, total: filtered.length };
    }
    const query: Record<string, unknown> = { limit: params?.limit ?? 20 };
    if (params?.status) query.status = params.status;
    if (params?.offset !== undefined) query.offset = params.offset;
    if (__DEV__) console.info('[API][client-bookings] request', { url: '/bookings/my', query });
    try {
      const response = await apiClient.get('/bookings/my', { params: query });
      if (__DEV__) console.info('[API][client-bookings] response', { status: response.status, type: typeof response.data });
      const data = response.data as any;
      // Backend returns PaginatedBookingsDto: { bookings: [], total }
      const rawList = data?.bookings ?? data ?? [];
      return {
        bookings: Array.isArray(rawList) ? rawList.map(transformBooking) : [],
        total: data?.total ?? (Array.isArray(rawList) ? rawList.length : 0),
      };
    } catch (e: any) {
      // TEMP DEBUG: surface the real error instead of the generic cloud screen
      if (__DEV__) console.error('[API][client-bookings] FAILED', {
        message: e?.message,
        status: e?.status,
        code: e?.code,
        isNetworkError: e?.isNetworkError,
      });
      throw e;
    }
  },

  // GET /bookings/:id
  getBookingById: async (id: string): Promise<Booking> => {
    if (IS_MOCK) {
      await mockDelay(300);
      const booking = MOCK_BOOKINGS.find((b) => b.id === id);
      if (!booking) throw new Error('Booking not found');
      return booking;
    }
    const response = await apiClient.get(`/bookings/${id}`);
    return transformBooking(response.data);
  },

  // POST /bookings
  // Backend fields: serviceId, scheduledAt (ISO datetime), notes?
  createBooking: async (data: CreateBookingRequest): Promise<Booking> => {
    if (IS_MOCK) {
      await mockDelay(1000);
      const newBooking: Booking = {
        id: `bk-${Date.now()}`,
        serviceId: data.serviceId,
        service: MOCK_BOOKINGS[0].service,
        clientId: 'user-001',
        client: {
          id: 'user-001', firstName: 'You', lastName: '',
          avatar: null, phone: '',
        },
        providerId: MOCK_BOOKINGS[0].providerId,
        provider: MOCK_BOOKINGS[0].provider,
        status: 'pending',
        paymentStatus: 'held',
        scheduledDate: data.scheduledDate,
        scheduledTime: data.scheduledTime,
        durationHours: data.durationHours,
        totalAmount: MOCK_BOOKINGS[0].totalAmount,
        currency: 'NGN',
        notes: data.notes,
        address: data.address,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return newBooking;
    }
    // Backend expects scheduledAt as a combined ISO datetime
    const address = data.address?.trim() ?? '';
    const scheduledAt = `${data.scheduledDate}T${data.scheduledTime}:00.000Z`;
    const response = await apiClient.post('/bookings', {
      serviceId: data.serviceId,
      scheduledAt,
      clientNotes: data.notes,   // backend field is clientNotes, not notes
      address: address || undefined,
      // Remote only when the client gave no address. The booking form
      // currently requires an address, so in practice this is false.
      isRemote: address === '',
    });
    return transformBooking(response.data);
  },

  // PATCH /bookings/:id/cancel
  // CancelBookingRequest.reason is required (non-empty, max 500) for both the
  // client and provider cancel endpoints.
  cancelBooking: async (id: string, reason: string): Promise<Booking> => {
    const safeReason = reason.trim();
    if (!safeReason) {
      throw new Error('A cancellation reason is required.');
    }
    if (IS_MOCK) {
      await mockDelay(600);
      const booking = MOCK_BOOKINGS.find((b) => b.id === id);
      if (!booking) throw new Error('Booking not found');
      return { ...booking, status: 'cancelled', cancellationReason: safeReason };
    }
    const response = await apiClient.patch(`/bookings/${id}/cancel`, {
      reason: safeReason,
    });
    return transformBooking(response.data);
  },

  // PATCH /bookings/:id/dispute — Raise a dispute (client).
  // DisputeBookingRequest doesn't exist on the backend — this endpoint takes
  // no body. Allowed when status is accepted or in_progress.
  disputeBooking: async (id: string): Promise<Booking> => {
    const response = await apiClient.patch(`/bookings/${id}/dispute`);
    return transformBooking(response.data);
  },

  // GET /bookings/:id/history — status change timeline (participant only).
  // Backend returns a plain array of BookingStatusHistoryDto.
  getBookingHistory: async (id: string): Promise<BookingStatusHistoryEntry[]> => {
    const response = await apiClient.get(`/bookings/${id}/history`);
    const data = response.data as any;
    return Array.isArray(data) ? data : [];
  },
};