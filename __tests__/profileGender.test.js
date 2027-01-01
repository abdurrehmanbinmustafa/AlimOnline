import fs from 'fs';
import path from 'path';
import { appointmentsApi, authApi } from '../src/api/api';
import { alimTitle, matchesGenderFilter, normalizeGender } from '../src/utils/gender';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// Gender profile mein user + Alim dono side (2 Jan 2027).
// Female Alim = Aalima, taake parent bachche ke liye female teacher
// dhoond sake.
describe('profile gender + Aalima label', () => {
  it('normalizes Male/Female, rejects anything else to empty', () => {
    expect(normalizeGender('female')).toBe('Female');
    expect(normalizeGender(' Male ')).toBe('Male');
    expect(normalizeGender('')).toBe('');
    expect(normalizeGender(undefined)).toBe('');
    expect(normalizeGender('other')).toBe('');
  });

  it('female Alim is Aalima, male/unset is Alim', () => {
    expect(alimTitle('Female')).toBe('Aalima');
    expect(alimTitle('Male')).toBe('Alim');
    expect(alimTitle(null)).toBe('Alim');
  });

  it('gender filter: Aalima search shows only Female', () => {
    expect(matchesGenderFilter('Female', 'Female')).toBe(true);
    expect(matchesGenderFilter('Male', 'Female')).toBe(false);
    expect(matchesGenderFilter(null, 'Female')).toBe(false);
    expect(matchesGenderFilter('Male', 'All')).toBe(true);
    expect(matchesGenderFilter(null, 'All')).toBe(true);
  });

  it('register sends normalized gender for customer and Alim', async () => {
    const bodies = [];
    global.fetch = jest.fn((url, opts) => {
      bodies.push(JSON.parse(opts.body));
      return ok({ userId: 1, user: {} });
    });
    await authApi.register({ fullName: 'A', email: 'a@b.c', password: 'x', role: 'Alim', gender: 'female' });
    await authApi.register({ fullName: 'B', email: 'b@b.c', password: 'x', role: 'Customer', gender: 'Male' });
    expect(bodies[0]).toMatchObject({ role: 'alim', gender: 'Female' });
    expect(bodies[1]).toMatchObject({ role: 'customer', gender: 'Male' });
  });

  it('alim cards carry gender + Aalima title; search passes gender filter', async () => {
    const urls = [];
    global.fetch = jest.fn((url) => {
      urls.push(String(url));
      return ok({
        alims: [
          { id: 7, name: 'Ustaza Fatima', gender: 'Female', title: 'Aalima' },
          { id: 8, name: 'Ustad Ahmed', gender: 'Male' },
          { id: 9, name: 'Ustad Old' },
        ],
      });
    });
    const alims = await appointmentsApi.getNearbyAlims(24.86, 67.0, 2500, 12, true, { gender: 'Female' });
    expect(urls[0]).toContain('gender=Female');
    expect(alims[0]).toMatchObject({ gender: 'Female', title: 'Aalima' });
    expect(alims[1]).toMatchObject({ gender: 'Male', title: 'Alim' });
    expect(alims[2].gender).toBeNull();
    expect(alims[2].title).toBe('Alim');
  });

  it('profile update sends gender (user + Alim paths)', async () => {
    const calls = [];
    global.fetch = jest.fn((url, opts) => {
      calls.push({ url: String(url), method: opts?.method, body: opts?.body ? JSON.parse(opts.body) : null });
      if (String(url).includes('/api/alims/')) return ok({ id: 7, name: 'Ustaza', gender: 'Female', title: 'Aalima' });
      return ok({ id: 7, userId: 7, role: 'alim', fullName: 'Ustaza', gender: 'Female' });
    });
    await authApi.updateProfile(7, { fullName: 'Ustaza', gender: 'female' });
    expect(calls[0].body).toMatchObject({ gender: 'Female' });

    calls.length = 0;
    const updated = await authApi.updateAlimProfile(7, {
      fullName: 'Ustaza', gender: 'Female', selectedFiqh: 'Hanafi', selectedServiceIds: [],
    });
    const userPut = calls.find((c) => c.url.includes('/api/users/'));
    const alimPut = calls.find((c) => c.url.includes('/api/alims/') && c.method === 'PUT');
    expect(userPut.body).toMatchObject({ gender: 'Female' });
    expect(alimPut.body).toMatchObject({ gender: 'Female' });
    expect(updated.gender).toBe('Female');
    expect(updated.title).toBe('Aalima');
  });

  it('backend stores gender on users with auto-upgrade, no manual SQL', () => {
    expect(read('backend/api/AlimNext.Api/Models/DomainModels.cs')).toContain('public string? Gender');
    expect(read('backend/api/AlimNext.Api/Program.cs')).toContain("COL_LENGTH('dbo.users', 'gender')");
    expect(read('backend/api/AlimNext.Api/Controllers/AlimsController.cs')).toContain('"Aalima"');
    expect(read('database/upgrade-features.sql')).toContain('gender NVARCHAR(20)');
  });

  it('screens show gender select + Aalima label + filter', () => {
    expect(read('src/screens/SignupScreen.js')).toContain('selectedGender');
    expect(read('src/screens/ProfileScreen.js')).toContain('selectedGender');
    expect(read('src/screens/alim/AlimProfile.js')).toContain("'Aalima'");
    expect(read('src/screens/booking/Step4_NearbyAalims.js')).toContain('Aalima (Female)');
    expect(read('src/screens/QuranTutorSearchScreen.js')).toContain('Aalima (Female)');
  });
});
