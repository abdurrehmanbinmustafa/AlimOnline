import {
  authApi,
  requestsApi,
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
