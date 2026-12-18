// __tests__/store/bookingStore.test.ts
// The multi-screen booking draft + optimistic bookings list.

import { useBookingStore } from '../../src/store/bookingStore';
import { MOCK_SERVICES } from '../../src/mock/mockData';

beforeEach(() => {
  useBookingStore.setState({ draft: useBookingStore.getState().draft, bookings: [] });
  useBookingStore.getState().clearDraft();
  useBookingStore.setState({ bookings: [] });
});

describe('booking draft', () => {
  test('starts empty and untouched', () => {
    const d = useBookingStore.getState().draft;
    expect(d).toMatchObject({
      serviceId: '',
      service: null,
      scheduledDate: '',
      durationHours: 1,
      notes: '',
      address: '',
    });
  });

  test('startBooking seeds a fresh draft from the chosen service', () => {
    useBookingStore.getState().startBooking(MOCK_SERVICES[0]);
    const d = useBookingStore.getState().draft;
    expect(d.serviceId).toBe('svc-1');
    expect(d.service?.id).toBe('svc-1');
    // scheduling fields still blank — the form fills them next
    expect(d.scheduledDate).toBe('');
  });

  test('updateDraft merges partial updates across the 3 screens', () => {
    useBookingStore.getState().startBooking(MOCK_SERVICES[1]);
    useBookingStore.getState().updateDraft({ scheduledDate: '2026-08-02', scheduledTime: '10:00' });
    useBookingStore.getState().updateDraft({ notes: 'Bring ladder', durationHours: 3 });
    const d = useBookingStore.getState().draft;
    expect(d).toMatchObject({
      serviceId: 'svc-2',          // untouched by later updates
      scheduledDate: '2026-08-02',
      scheduledTime: '10:00',
      notes: 'Bring ladder',
      durationHours: 3,
    });
  });

  test('clearDraft resets to the EMPTY draft (service reference included)', () => {
    useBookingStore.getState().startBooking(MOCK_SERVICES[2]);
    useBookingStore.getState().updateDraft({ notes: 'temp' });
    useBookingStore.getState().clearDraft();
    const d = useBookingStore.getState().draft;
    expect(d.service).toBeNull();
    expect(d.serviceId).toBe('');
    expect(d.notes).toBe('');
  });
});

describe('confirmed bookings list', () => {
  test('setBookings replaces the whole list', () => {
    useBookingStore.getState().setBookings([{ id: 'bk-1' } as any, { id: 'bk-2' } as any]);
    expect(useBookingStore.getState().bookings.map((b) => b.id)).toEqual(['bk-1', 'bk-2']);
  });

  test('addBooking prepends the optimistic booking', () => {
    useBookingStore.getState().setBookings([{ id: 'bk-old' } as any]);
    useBookingStore.getState().addBooking({ id: 'bk-new' } as any);
    expect(useBookingStore.getState().bookings.map((b) => b.id)).toEqual(['bk-new', 'bk-old']);
  });
});
