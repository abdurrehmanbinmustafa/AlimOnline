import fs from 'fs';
import path from 'path';
import { teachingApi } from '../src/api/api';
import { rukuAyahRange, RUKU_STARTS, SURAH_AYAH_COUNTS } from '../src/utils/quranRuku';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});

// Mark Ruku regression (2 Jan 2027): Juz 1 Ruku 1 Complete failed with
// "Ruku range is invalid for this Surah." because the backend validated
// against the optional verified-dataset tables, which are created
// empty. The frontend payload must carry the exact ruku range
// (start/end surah + ayah) and the backend validates it against the
// canonical structure embedded in QuranRukuData.cs.
describe('mark ruku ayah-progress payload', () => {
  let progressPayloads;

  beforeEach(() => {
    progressPayloads = [];
    global.fetch = jest.fn((url, opts = {}) => {
      const u = String(url);
      if (u.includes('/api/quran/ayah-progress')) {
        progressPayloads.push(JSON.parse(opts.body));
        return ok({ status: 'Complete' });
      }
      if (u.includes('/api/quran/enrollments')) {
        return ok([{ id: 5, studentId: 12, teacherId: 7, status: 'accepted' }]);
      }
      return ok([]);
    });
  });

  it('Juz 1 Ruku 1 sends Surah 1 ayahs 1-7', async () => {
    await teachingApi.markRukuComplete(12, 1, 7, 5);
    expect(progressPayloads).toHaveLength(1);
    expect(progressPayloads[0]).toMatchObject({
      studentId: 12, enrollmentId: 5,
      surahNumber: 1, startAyah: 1, endSurahNumber: 1, endAyah: 7,
      status: 'Complete',
    });
  });

  it('surah-boundary ruku 41 sends 2:284-2:286 (end of Al-Baqarah)', async () => {
    await teachingApi.markRukuComplete(12, 41, 7, 5);
    expect(progressPayloads[0]).toMatchObject({
      surahNumber: 2, startAyah: 284, endSurahNumber: 2, endAyah: 286,
    });
  });

  it('last ruku 556 sends 114:1-114:6, repeat too', async () => {
    await teachingApi.repeatRuku(12, 556, 7, 5);
    expect(progressPayloads[0]).toMatchObject({
      surahNumber: 114, startAyah: 1, endSurahNumber: 114, endAyah: 6,
      status: 'Repeat',
    });
  });

  it('every ruku payload end is inside its end surah', () => {
    for (let overall = 1; overall <= 556; overall += 1) {
      const r = rukuAyahRange(overall);
      expect(r.startAyah).toBeGreaterThanOrEqual(1);
      expect(r.startAyah).toBeLessThanOrEqual(SURAH_AYAH_COUNTS[r.startSurah - 1]);
      expect(r.endAyah).toBeGreaterThanOrEqual(1);
      expect(r.endAyah).toBeLessThanOrEqual(SURAH_AYAH_COUNTS[r.endSurah - 1]);
      expect(r.endSurah).toBeGreaterThanOrEqual(r.startSurah);
    }
  });

  it('backend QuranRukuData mirrors the frontend ruku dataset', () => {
    const cs = fs.readFileSync(
      path.join(__dirname, '..', 'backend/api/AlimNext.Api/Data/QuranRukuData.cs'),
      'utf8',
    );
    const countsBlock = cs.match(/SurahAyahCounts =\s*\{([\s\S]*?)\};/)[1];
    const counts = countsBlock.split(',').map((x) => x.trim()).filter(Boolean).map(Number);
    expect(counts).toEqual([...SURAH_AYAH_COUNTS]);

    const startsBlock = cs.match(/RukuStarts =\s*\{([\s\S]*?)\};/)[1];
    const starts = [...startsBlock.matchAll(/\((\d+), (\d+)\)/g)]
      .map((m) => `${m[1]}:${m[2]}`);
    expect(starts).toEqual([...RUKU_STARTS]);
  });

  it('backend no longer validates mark-ruku against empty dataset tables', () => {
    const controller = fs.readFileSync(
      path.join(__dirname, '..', 'backend/api/AlimNext.Api/Controllers/QuranController.cs'),
      'utf8',
    );
    const save = controller.slice(controller.indexOf('SaveAyahProgress'));
    const body = save.slice(0, save.indexOf('GetDashboard'));
    expect(body).toContain('QuranRukuData.RukuRangeStartingAt');
    expect(body).not.toContain('db.QuranSurahs');
    expect(body).not.toContain('db.QuranRukus');
  });
});
