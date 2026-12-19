// __tests__/helpers/mockFactories.ts
// Small factories shared by hook + integration tests. Shapes mirror the
// backend BookingDto rows AFTER transformBooking (what the hooks consume).

export function mockBookingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'bk-1',
    serviceId: 'svc-1',
    clientId: 'cl-1',
    providerId: 'pv-1',
    title: 'Plumbing job',
    status: 'pending',
    paymentStatus: 'unpaid',
    scheduledDate: '2026-07-20',
    scheduledTime: '09:30',
    durationHours: 2,
    totalAmount: 25000,
    currency: 'NGN',
    notes: 'Bring a ladder',
    address: 'Area 47, Lilongwe',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}

export function MOCK_PAGED(bookings: unknown[], total: number) {
  return { bookings, total };
}

export function mockProviderBookingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'bk-1',
    clientId: 'cl-1',
    providerId: 'pv-1',
    serviceId: 'svc-1',
    skillId: 'sk-1',
    title: 'Plumbing job',
    status: 'pending',
    pricingType: 'fixed',
    quotedPrice: 25000,
    currency: 'NGN',
    scheduledDate: '2026-07-20',
    scheduledTime: '09:30',
    paymentStatus: 'unpaid',
    isRemote: false,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}
