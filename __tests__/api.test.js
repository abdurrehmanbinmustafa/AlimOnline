import {
  appointmentsApi,
  authApi,
  availabilityApi,
  requestsApi,
  setApiBaseUrl,
  getApiBaseUrl,
  teachingApi,
  setAuthToken,
  getAuthToken,
  setUnauthorizedHandler,
} from '../src/api/api';

describe('authApi.register', () => {
  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(JSON.stringify({ success: true })),
      })
    );
  });

  it('registers without throwing when MACHINE_IP is not defined', async () => {
    await expect(
      authApi.register({
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'secret123',
        phoneNumber: '1234567890',
        city: 'Lahore',
        role: 'Customer',
        fiqh: 'Hanafi',
      })
    ).resolves.toEqual({ success: true });
  });

  it('does not retry registration after an HTTP error', async () => {
    global.fetch.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 400,
        text: () => Promise.resolve(JSON.stringify({ message: 'Email already in use.' })),
      })
    );

    await expect(
      authApi.register({
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'secret123',
        phoneNumber: '1234567890',
        city: 'Lahore',
        role: 'Customer',
        fiqh: 'Hanafi',
      })
    ).rejects.toThrow('Email already in use.');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('fetches customer requests from the customer endpoint', async () => {
    await expect(requestsApi.getRequestsForCustomer(12)).resolves.toEqual({ success: true });

    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/requests/customer/12');
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'GET' }));
  });

  it('loads Quran progress and marks a read ayah', async () => {
    await teachingApi.getQuranProgress(12);
    let lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/teaching/quran-progress/customer/12');
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'GET' }));

    await teachingApi.markQuranAyahRead(12, 2, {
      surahName: 'Al-Baqarah',
      ayahNumber: 1,
      totalAyahs: 286,
    });
    lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain(
      '/api/teaching/quran-progress/customer/12/surah/2',
    );
    expect(lastCall[1]).toEqual(
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          surahName: 'Al-Baqarah',
          ayahNumber: 1,
          totalAyahs: 286,
        }),
      }),
    );
  });

  it('loads the ruku summary and marks the next ruku complete', async () => {
    await teachingApi.getRukuSummary(12);
    let lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain(
      '/api/teaching/quran-progress/customer/12/ruku-summary',
    );
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'GET' }));

    await teachingApi.markRukuComplete(12, 88);
    lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain(
      '/api/teaching/quran-progress/customer/12/ruku/complete',
    );
    expect(lastCall[1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ rukuNumber: 88 }),
      }),
    );

    // rukuNumber is optional: omitted means "complete the next ruku".
    await teachingApi.markRukuComplete(12);
    lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[1]).toEqual(
      expect.objectContaining({ method: 'POST', body: JSON.stringify({}) }),
    );
  });

  it('records a permanent ruku repeat', async () => {
    await teachingApi.repeatRuku(12, 88);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain(
      '/api/teaching/quran-progress/customer/12/ruku/repeat',
    );
    expect(lastCall[1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ rukuNumber: 88 }),
      }),
    );
  });

  it('loads an assigned Quran student profile for the Alim', async () => {
    await teachingApi.getStudentProfile(7, 12);

    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain(
      '/api/teaching/attendance/alim/7/student/12',
    );
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'GET' }));
  });
});

describe('JWT auth header handling', () => {
  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(JSON.stringify({ success: true })),
      })
    );
  });

  afterEach(() => {
    setAuthToken(null);
    setUnauthorizedHandler(null);
  });

  it('attaches the Bearer token when one is set', async () => {
    setAuthToken('test-token');
    await requestsApi.getRequestsForCustomer(12);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[1].headers.Authorization).toBe('Bearer test-token');
  });

  it('sends no Authorization header without a token', async () => {
    await requestsApi.getRequestsForCustomer(12);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[1].headers.Authorization).toBeUndefined();
  });

  it('clears the token and notifies on 401 from a protected endpoint', async () => {
    const onUnauthorized = jest.fn();
    setAuthToken('expired-token');
    setUnauthorizedHandler(onUnauthorized);
    global.fetch.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 401,
        text: () => Promise.resolve(JSON.stringify({ message: 'Unauthorized' })),
      })
    );

    await expect(requestsApi.getRequestsForCustomer(12)).rejects.toThrow('Unauthorized');
    expect(getAuthToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not treat a failed login 401 as session expiry', async () => {
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    global.fetch.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 401,
        text: () => Promise.resolve(JSON.stringify({ message: 'Invalid credentials.' })),
      })
    );

    await expect(authApi.login('a@b.com', 'wrong')).rejects.toThrow('Invalid credentials.');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});


describe('alim api route matching', () => {
  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(JSON.stringify({ success: true })),
      })
    );
  });

  it('passes nearby fiqh/service/availability filters as query params', async () => {
    await appointmentsApi.getNearbyAlims(33.7, 73.1, 2500, 12, true, {
      fiqh: 'Hanafi',
      serviceId: 1001,
      day: 'Monday',
      time: '09:00',
    });
    const url = global.fetch.mock.calls.at(-1)[0];
    expect(url).toContain('/api/appointments/nearby?');
    expect(url).toContain('radiusKm=2500');
    expect(url).toContain('customerId=12');
    expect(url).toContain('outOfRangeOnly=true');
    expect(url).toContain('fiqh=Hanafi');
    expect(url).toContain('serviceId=1001');
    expect(url).toContain('day=Monday');
    expect(url).toContain('time=09%3A00');
  });

  it('cancels an appointment through the status endpoint', async () => {
    await appointmentsApi.cancelAppointment(42);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/appointments/42/status');
    expect(lastCall[1]).toEqual(
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ status: 'cancelled' }),
      }),
    );
  });

  it('auto-saves namaz times through the prayer-times endpoint', async () => {
    const prayerTimes = {
      fajr: { start: '05:00:00', end: '06:00:00' },
      zuhr: null,
      asr: null,
      maghrib: null,
      isha: null,
    };
    await availabilityApi.updatePrayerTimes(7, prayerTimes);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/availability/alim/7/prayer-times');
    expect(lastCall[1]).toEqual(
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ prayerTimes }),
      }),
    );
  });

  it('deletes an availability entry by id', async () => {
    await availabilityApi.deleteAvailability(7);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/availability/7');
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'DELETE' }));
  });

  it('surfaces ASP.NET validation problem-details messages', async () => {
    global.fetch.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 400,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              title: 'One or more validation errors occurred.',
              errors: { ServiceRadius: ['The field ServiceRadius must be between 5 and 100.'] },
            }),
          ),
      })
    );
    await expect(
      authApi.updateAlimProfile(3, { serviceRadius: 500 }),
    ).rejects.toThrow('must be between 5 and 100');
  });

  it('fetches same-fiqh transfer candidates for an appointment', async () => {
    await appointmentsApi.getTransferCandidates(42);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/appointments/42/transfer-candidates');
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'GET' }));
  });

  it('transfers an appointment to another Alim', async () => {
    await appointmentsApi.transferAppointment(42, 7);
    const lastCall = global.fetch.mock.calls.at(-1);
    expect(lastCall[0]).toContain('/api/appointments/42/transfer');
    expect(lastCall[1]).toEqual(expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(lastCall[1].body)).toEqual({ toAlimId: 7 });
  });

  it('honours setApiBaseUrl for subsequent requests', async () => {
    setApiBaseUrl('http://192.168.1.50:9999/');
    try {
      expect(getApiBaseUrl()).toBe('http://192.168.1.50:9999');
      await requestsApi.getRequestsForAlim(5);
      expect(global.fetch.mock.calls.at(-1)[0]).toBe(
        'http://192.168.1.50:9999/api/requests/alim/5',
      );
    } finally {
      setApiBaseUrl('http://localhost:9999');
    }
  });
});
