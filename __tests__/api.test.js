import {
  appointmentsApi, authApi, availabilityApi, favoritesApi, ratingsApi,
  requestsApi, setApiBaseUrl, getApiBaseUrl, teachingApi,
  setAuthToken, getAuthToken, setUnauthorizedHandler,
} from '../src/api/api';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});

describe('common backend (AlimNext.Api) adapter', () => {
  beforeEach(() => { global.fetch = jest.fn(() => ok({ success: true })); });
  afterEach(() => { setAuthToken(null); setUnauthorizedHandler(null); });

  it('registers with lowercase role on /api/auth/register', async () => {
    await authApi.register({ fullName: 'Test', email: 't@e.com', password: 'x', role: 'Customer', fiqh: 'Hanafi' });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain(':5233/api/auth/register');
    expect(opts.credentials).toBe('include');
    expect(JSON.parse(opts.body).role).toBe('customer');
  });

  it('login returns cookie-session marker and normalized user', async () => {
    global.fetch.mockImplementationOnce(() => ok({ id: 9, userId: 9, role: 'alim', fullName: 'A', email: 'a@b.c' }));
    const result = await authApi.login('a@b.c', 'pw');
    expect(result.token).toBe('cookie-session');
    expect(result.userId).toBe(9);
    expect(result.user.role).toBe('Alim');
  });

  it('fetches customer requests from service-requests', async () => {
    global.fetch.mockImplementationOnce(() => ok([{
      id: 3, customerId: 12, alimId: 7, requestDate: '2027-01-05', requestTime: '10:00',
      status: 'pending', service: { id: 1, name: 'Nikah' },
      alim: { fullName: 'Mufti' }, customer: { fullName: 'Cust' }, appointment: null,
    }]));
    const list = await requestsApi.getRequestsForCustomer(12);
    expect(global.fetch.mock.calls.at(-1)[0]).toContain('/api/service-requests?customerId=12');
    expect(list[0].requestId).toBe(3);
    expect(list[0].serviceName).toBe('Nikah');
    expect(list[0].alimName).toBe('Mufti');
  });

  it('accepts a request through the accept endpoint', async () => {
    await requestsApi.updateStatus(3, 'accepted', { alimId: 7 });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/service-requests/3/accept');
    expect(opts.method).toBe('POST');
  });

  it('nearby Aalims uses /api/alims with fiqh and translated service id', async () => {
    global.fetch.mockImplementation((url) => (String(url).includes('/api/services')
      ? ok([{ id: 6, name: 'Quran Tutor' }])
      : ok({ alims: [{ id: 7, name: 'Mufti', rating: 5, reviews: 2, distanceKm: 3, services: ['Quran Tutor'], prayerTimes: [{ name: 'Fajr', time: '05:00', endTime: '06:00' }] }] })));
    const list = await appointmentsApi.getNearbyAlims(33.7, 73.1, 50, 12, false, { fiqh: 'Hanafi', serviceId: 1001, time: '09:00' });
    const url = global.fetch.mock.calls.at(-1)[0];
    expect(url).toContain('/api/alims?');
    expect(url).toContain('fiqh=Hanafi');
    expect(url).toContain('serviceId=6');
    expect(list[0].alimId).toBe(7);
    expect(list[0].fullName).toBe('Mufti');
    expect(list[0].prayerTimes.fajr.start).toBe('05:00');
  });

  it('cancels via PATCH status with reason', async () => {
    await appointmentsApi.cancelAppointment(42, 12);
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/appointments/42/status');
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body).status).toBe('cancelled');
  });

  it('transfer uses delegations endpoints', async () => {
    await appointmentsApi.getTransferCandidates(42, 7);
    expect(global.fetch.mock.calls.at(-1)[0]).toContain('/api/delegations/service-candidates?appointmentId=42&alimId=7');
    await appointmentsApi.transferAppointment(42, 8, 'busy', 7);
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/delegations/service?appointmentId=42&alimId=7');
    expect(JSON.parse(opts.body).substituteAlimId).toBe(8);
  });

  it('favorites and reviews map to new routes', async () => {
    await favoritesApi.add(12, 7);
    expect(global.fetch.mock.calls.at(-1)[0]).toContain('/api/favorites/7');
    await ratingsApi.create({ customerId: 12, alimId: 7, appointmentId: 42, rating: 5, comment: 'good' });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/reviews');
    expect(JSON.parse(opts.body)).toEqual(expect.objectContaining({ reviewerId: 12, revieweeId: 7, rating: 5 }));
  });

  it('prayer times save through alim profile update', async () => {
    await availabilityApi.updatePrayerTimes(7, { fajr: { start: '05:00', end: '06:00' }, zuhr: null, asr: null, maghrib: null, isha: null });
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toContain('/api/alims/7');
    expect(JSON.parse(opts.body).fajrTime).toBe('05:00');
  });

  it('ruku summary derives from lesson sessions', async () => {
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/quran/enrollments')) return ok([{ id: 1, teacherId: 7, status: 'accepted', teacherName: 'Mufti' }]);
      if (u.includes('/api/quran/lesson-sessions')) return ok([{ id: 1, lessonDate: '2027-01-01', surahNumber: 1, startAyah: 1, endAyah: 7, status: 'Completed' }]);
      return ok([]);
    });
    const summary = await teachingApi.getRukuSummary(12);
    expect(summary.completedRukus).toBe(1);
    expect(summary.currentRukuOverall).toBe(2);
  });

  it('401 on protected endpoint clears session and notifies', async () => {
    const onUnauthorized = jest.fn();
    setAuthToken('cookie-session');
    setUnauthorizedHandler(onUnauthorized);
    global.fetch.mockImplementationOnce(() => Promise.resolve({
      ok: false, status: 401, text: () => Promise.resolve(JSON.stringify({ error: 'Unauthorized' })),
    }));
    await expect(requestsApi.getRequestsForCustomer(12)).rejects.toThrow('Unauthorized');
    expect(getAuthToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('honours setApiBaseUrl', async () => {
    setApiBaseUrl('http://192.168.1.50:5233/');
    try {
      expect(getApiBaseUrl()).toBe('http://192.168.1.50:5233');
      await requestsApi.getRequestsForCustomer(5);
      expect(global.fetch.mock.calls.at(-1)[0]).toBe('http://192.168.1.50:5233/api/service-requests?customerId=5');
    } finally {
      setApiBaseUrl('http://10.0.2.2:5233');
    }
  });
});
